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
import { writePsdTier2, type WriteDocument, type WriteLayer } from './tier2.js';

export type ModelledLayerKind = 'pixel' | 'adjustment' | 'fill' | 'shape' | 'group';

export interface ModelledWriteLayer extends WriteLayer {
  readonly kind?: ModelledLayerKind;
  readonly extraTagged?: Readonly<Record<string, Uint8Array>>;
  readonly adjustmentKind?: string;
  readonly adjustmentParams?: Readonly<Record<string, number | boolean | string>>;
  readonly fillRgb?: readonly [number, number, number];
  readonly strokeRgb?: readonly [number, number, number];
  readonly strokeWidth?: number;
}

export interface ModelledWriteDocument {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly ModelledWriteLayer[];
  readonly compositeRgba?: Uint8Array | null;
  /** Unmodelled tagged blocks to re-emit on layers (**P4-01**). */
  readonly preserve?: PreserveBag;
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
  if (kind === 'brightnessContrast') {
    items.push(item('Brgh', { t: 'long', v: Number(params.brightness ?? 0) | 0 }));
    items.push(item('Cntr', { t: 'long', v: Number(params.contrast ?? 0) | 0 }));
  } else if (kind === 'posterize') {
    items.push(item('Lvls', { t: 'long', v: Number(params.levels ?? 4) | 0 }));
  } else if (kind === 'threshold') {
    items.push(item('Lvl ', { t: 'long', v: Number(params.level ?? 128) | 0 }));
  } else if (kind === 'hueSaturation') {
    items.push(item('H   ', { t: 'long', v: Number(params.hue ?? 0) | 0 }));
    items.push(item('Strt', { t: 'long', v: Number(params.saturation ?? 0) | 0 }));
    items.push(item('Lght', { t: 'long', v: Number(params.lightness ?? 0) | 0 }));
  } else if (kind !== 'invert') {
    items.push(item('Nm  ', { t: 'str', v: kind }));
  }
  return withVersion16(writeDescriptor('null', items));
}

/** Shape layer vector stroke/fill minimal descriptors (**P3-29**). */
export function buildShapeFillStrokeTagged(opts: {
  fillRgb?: readonly [number, number, number];
  strokeRgb?: readonly [number, number, number];
  strokeWidth?: number;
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
    if (L.kind === 'fill' && L.fillRgb) {
      tags.SoCo = buildSolidFillTagged(L.fillRgb);
    }
    if (L.kind === 'shape') {
      Object.assign(
        tags,
        buildShapeFillStrokeTagged({
          fillRgb: L.fillRgb,
          strokeRgb: L.strokeRgb,
          strokeWidth: L.strokeWidth,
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
  } satisfies WriteDocument);
  return { psd, taggedByLayerIndex };
}

export function writePsdWithModelledLayers(doc: ModelledWriteDocument): Uint8Array {
  return writeModelledPsd(doc).psd;
}