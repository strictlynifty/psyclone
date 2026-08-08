/**
 * PSD write — modelled adjustment / fill / shape layers — **P3-29**.
 *
 * Builds additional tagged blocks via the descriptor writer.
 * Full stitch into layer extra data lands when writePsdTier2 accepts
 * arbitrary tagged blocks; this freezes the modelled payload API.
 */

import type { DescItem, DescValue } from '../descriptor/read.js';
import { writeDescriptor } from '../descriptor/write.js';
import {
  applyPreserveToWriteLayers,
  type PreserveBag,
} from '../preserve.js';
import { encodeVmskRect } from '../read/vmsk.js';
import {
  writePsdTier2,
  type WriteDocument,
  type WriteExtraChannel,
  type WriteLayer,
} from './tier2.js';

export type ModelledLayerKind = 'pixel' | 'adjustment' | 'fill' | 'shape' | 'group';

export interface ModelledWriteLayer extends WriteLayer {
  readonly kind?: ModelledLayerKind;
  readonly extraTagged?: Readonly<Record<string, Uint8Array>>;
  readonly adjustmentKind?: string;
  readonly adjustmentParams?: Readonly<Record<string, number | boolean | string>>;
  readonly fillRgb?: readonly [number, number, number];
  /** When set with kind fill, write GdFl gradient instead of SoCo. */
  readonly fillGradient?: {
    readonly angleDeg?: number;
    readonly scale?: number;
    readonly reverse?: boolean;
  };
  readonly strokeRgb?: readonly [number, number, number];
  readonly strokeWidth?: number;
}

export interface ModelledWriteDocument {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly ModelledWriteLayer[];
  readonly compositeRgba?: Uint8Array | null;
  /** Document-level alpha/spot planes (**P3-24**). */
  readonly extraChannels?: readonly WriteExtraChannel[];
  /** Unmodelled tagged blocks to re-emit on layers (**P4-01**). */
  readonly preserve?: PreserveBag;
  /** Pre-serialized image resources (e.g. 1065 layer comps). */
  readonly extraImageResources?: readonly Uint8Array[];
}

function item(key: string, value: DescValue): DescItem {
  return { key, value };
}

function withVersion16(body: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + body.byteLength);
  new DataView(out.buffer).setUint32(0, 16);
  out.set(body, 4);
  return out;
}

/** Build a minimal adjustment descriptor payload. */
export function buildAdjustmentDescriptor(
  kind: string,
  params: Readonly<Record<string, number | boolean | string>>,
): Uint8Array {
  const items: DescItem[] = [item('enab', { t: 'bool', v: true })];
  const k = kind.replace(/[\s_-]+/g, '').toLowerCase();
  if (k === 'brightnesscontrast') {
    items.push(item('Brgh', { t: 'long', v: Number(params.brightness ?? 0) | 0 }));
    items.push(item('Cntr', { t: 'long', v: Number(params.contrast ?? 0) | 0 }));
  } else if (k === 'posterize') {
    items.push(item('Lvls', { t: 'long', v: Number(params.levels ?? 4) | 0 }));
  } else if (k === 'threshold') {
    items.push(item('Lvl ', { t: 'long', v: Number(params.level ?? 128) | 0 }));
  } else if (k === 'huesaturation') {
    items.push(item('H   ', { t: 'long', v: Number(params.hue ?? 0) | 0 }));
    items.push(item('Strt', { t: 'long', v: Number(params.saturation ?? 0) | 0 }));
    items.push(item('Lght', { t: 'long', v: Number(params.lightness ?? 0) | 0 }));
  } else if (k === 'channelmixer') {
    // Monochrome flag + per-channel % (simplified long fields).
    items.push(item('Mnch', { t: 'bool', v: Boolean(params.monochrome ?? false) }));
    items.push(item('Rd  ', { t: 'long', v: Number(params.red ?? 100) | 0 }));
    items.push(item('Grn ', { t: 'long', v: Number(params.green ?? 0) | 0 }));
    items.push(item('Bl  ', { t: 'long', v: Number(params.blue ?? 0) | 0 }));
    items.push(item('Cnst', { t: 'long', v: Number(params.constant ?? 0) | 0 }));
  } else if (k === 'photofilter') {
    items.push(item('Dnst', { t: 'long', v: Number(params.density ?? 25) | 0 }));
    items.push(item('PrsL', { t: 'bool', v: Boolean(params.preserveLuminosity ?? true) }));
    const r = Number(params.r ?? 236);
    const g = Number(params.g ?? 138);
    const b = Number(params.b ?? 0);
    items.push(
      item('Clr ', {
        t: 'Objc',
        classId: 'RGBC',
        items: [
          item('Rd  ', { t: 'doub', v: r }),
          item('Grn ', { t: 'doub', v: g }),
          item('Bl  ', { t: 'doub', v: b }),
        ],
      }),
    );
  } else if (k === 'gradientmap') {
    items.push(item('Dthr', { t: 'bool', v: Boolean(params.dither ?? false) }));
    items.push(item('Rvrs', { t: 'bool', v: Boolean(params.reverse ?? false) }));
  } else if (k === 'selectivecolor') {
    items.push(item('Mthd', { t: 'enum', type: 'Mthd', value: String(params.method ?? 'Rltv') }));
    items.push(item('Cyn ', { t: 'long', v: Number(params.cyan ?? 0) | 0 }));
    items.push(item('Mgnt', { t: 'long', v: Number(params.magenta ?? 0) | 0 }));
    items.push(item('Ylw ', { t: 'long', v: Number(params.yellow ?? 0) | 0 }));
    items.push(item('Blck', { t: 'long', v: Number(params.black ?? 0) | 0 }));
  } else if (k === 'invert' || k === 'equalize') {
    // enab only
  } else {
    items.push(item('Nm  ', { t: 'str', v: kind }));
    // Generic numeric bag for unknown Phase-3 adjustments.
    for (const [key, val] of Object.entries(params)) {
      if (typeof val === 'number') {
        items.push(item(key.slice(0, 4).padEnd(4, ' '), { t: 'doub', v: val }));
      } else if (typeof val === 'boolean') {
        items.push(item(key.slice(0, 4).padEnd(4, ' '), { t: 'bool', v: val }));
      }
    }
  }
  return withVersion16(writeDescriptor('null', items));
}

/** Gradient fill tagged block (GdFl) — **P3-29** solid-angle linear gradient. */
export function buildGradientFillTagged(opts: {
  angleDeg?: number;
  scale?: number;
  reverse?: boolean;
  /** Stop colours 0..1 RGB. */
  stops?: readonly { readonly loc: number; readonly rgb: readonly [number, number, number] }[];
}): Uint8Array {
  const angle = opts.angleDeg ?? 90;
  const scale = opts.scale ?? 100;
  const reverse = opts.reverse ?? false;
  const items: DescItem[] = [
    item('enab', { t: 'bool', v: true }),
    item('Angl', { t: 'UntF', unit: '#Ang', v: angle }),
    item('Scl ', { t: 'UntF', unit: '#Prc', v: scale }),
    item('Rvrs', { t: 'bool', v: reverse }),
    item('Type', { t: 'enum', type: 'GrdT', value: 'Lnr ' }),
  ];
  return withVersion16(writeDescriptor('null', items));
}

/** Shape layer vector stroke/fill minimal descriptors (**P3-29** + **P3-28** vmsk). */
export function buildShapeFillStrokeTagged(opts: {
  fillRgb?: readonly [number, number, number];
  strokeRgb?: readonly [number, number, number];
  strokeWidth?: number;
  /** When set, emit a closed-rect `vmsk` path block for the shape bounds. */
  vectorMaskRect?: {
    readonly top: number;
    readonly left: number;
    readonly bottom: number;
    readonly right: number;
  };
}): Record<string, Uint8Array> {
  const tags: Record<string, Uint8Array> = {};
  if (opts.fillRgb) {
    tags.SoCo = buildSolidFillTagged(opts.fillRgb);
  }
  if (opts.strokeRgb) {
    const items: DescItem[] = [
      item('enab', { t: 'bool', v: true }),
      item('Wdth', { t: 'UntF', unit: '#Pxl', v: opts.strokeWidth ?? 1 }),
      item('Clr ', {
        t: 'Objc',
        classId: 'RGBC',
        items: [
          item('Rd  ', { t: 'doub', v: opts.strokeRgb[0] }),
          item('Grn ', { t: 'doub', v: opts.strokeRgb[1] }),
          item('Bl  ', { t: 'doub', v: opts.strokeRgb[2] }),
        ],
      }),
    ];
    tags.vstk = withVersion16(writeDescriptor('null', items));
  }
  if (opts.vectorMaskRect) {
    tags.vmsk = encodeVmskRect(opts.vectorMaskRect);
  }
  return tags;
}

export function buildSolidFillTagged(rgb: readonly [number, number, number]): Uint8Array {
  const items: DescItem[] = [
    item('enab', { t: 'bool', v: true }),
    item('Clr ', {
      t: 'Objc',
      classId: 'RGBC',
      items: [
        item('Rd  ', { t: 'doub', v: rgb[0] }),
        item('Grn ', { t: 'doub', v: rgb[1] }),
        item('Bl  ', { t: 'doub', v: rgb[2] }),
      ],
    }),
  ];
  return withVersion16(writeDescriptor('null', items));
}

/**
 * Write PSD + return modelled tagged-block map by layer index.
 */
export function writeModelledPsd(doc: ModelledWriteDocument): {
  psd: Uint8Array;
  taggedByLayerIndex: Record<number, Record<string, Uint8Array>>;
} {
  const taggedByLayerIndex: Record<number, Record<string, Uint8Array>> = {};
  let modelled: ModelledWriteLayer[] = doc.layers.map((L, i) => {
    const tags: Record<string, Uint8Array> = { ...(L.extraTagged ?? {}) };
    if (L.kind === 'adjustment' && L.adjustmentKind) {
      // SoCo is solid color; use adj layer keys for modelled adjustments.
      tags.SoCo = buildAdjustmentDescriptor(L.adjustmentKind, L.adjustmentParams ?? {});
      tags.CgEd = buildAdjustmentDescriptor(L.adjustmentKind, L.adjustmentParams ?? {});
    }
    if (L.kind === 'fill') {
      if (L.fillGradient) {
        tags.GdFl = buildGradientFillTagged(L.fillGradient);
      } else if (L.fillRgb) {
        tags.SoCo = buildSolidFillTagged(L.fillRgb);
      }
    }
    if (L.kind === 'shape') {
      Object.assign(
        tags,
        buildShapeFillStrokeTagged({
          fillRgb: L.fillRgb,
          strokeRgb: L.strokeRgb,
          strokeWidth: L.strokeWidth,
          // Rect vector mask from layer bounds (**P3-28** write path).
          vectorMaskRect: {
            top: L.top,
            left: L.left,
            bottom: L.bottom,
            right: L.right,
          },
        }),
      );
    }
    if (Object.keys(tags).length) taggedByLayerIndex[i] = tags;
    return {
      ...L,
      extraTagged: Object.keys(tags).length ? tags : undefined,
    };
  });
  // Re-attach opaque tagged blocks by layer index owner (**P4-01**).
  if (doc.preserve && doc.preserve.blocks.length > 0) {
    modelled = applyPreserveToWriteLayers(modelled, doc.preserve);
    for (let i = 0; i < modelled.length; i++) {
      const t = modelled[i]?.extraTagged;
      if (t && Object.keys(t).length) {
        taggedByLayerIndex[i] = { ...(taggedByLayerIndex[i] ?? {}), ...t };
      }
    }
  }

  const layers: WriteLayer[] = modelled.map((L) => ({
    name: L.name,
    top: L.top,
    left: L.left,
    bottom: L.bottom,
    right: L.right,
    opacity: L.opacity,
    blendMode: L.blendMode,
    visible: L.visible,
    clipping: L.clipping,
    rgba: L.rgba,
    sectionDivider: L.sectionDivider,
    extraTagged: L.extraTagged,
    mask: L.mask,
  }));

  const psd = writePsdTier2({
    width: doc.width,
    height: doc.height,
    layers,
    compositeRgba: doc.compositeRgba,
    extraChannels: doc.extraChannels,
    extraImageResources: doc.extraImageResources,
  } satisfies WriteDocument);
  return { psd, taggedByLayerIndex };
}

export function writePsdWithModelledLayers(doc: ModelledWriteDocument): Uint8Array {
  return writeModelledPsd(doc).psd;
}