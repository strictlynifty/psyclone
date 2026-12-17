/**
 * PSD → document-shaped ingest — **P1-29**, ADR-008, `07` §7.
 *
 * Produces a plain JSON-serializable tree the core can apply as Insert patches.
 * Does **not** touch React or put pixels in UI state.
 * **P4-01:** attaches a `PreserveBag` of unmodelled tagged blocks from Tier 3.
 */

import {
  bagFromTier3Other,
  countOpaque,
  emptyPreserveBag,
  MODELLED_TAGGED_KEYS,
  SHALLOW_REEMIT_TAGGED_KEYS,
  type PreserveBag,
} from './preserve.js';
import { extractLfx2StyleJson } from './read/lfx2Style.js';
import type { LayerTreeNode, PsdLayerRecord } from './read/tier2.js';
import { layersToTree, readPsdTier2 } from './read/tier2.js';
import { collectArtboardsFromTagged, collectMembershipFromLayerOrder } from './write/artboards.js';
import type { ArtboardExport } from './write/artboards.js';
import { decodeLayerCmls, extractCmlsFromShmd } from './write/layerComps.js';

/** One ingested pixel layer ready for core `LayerSpec` JSON. */
export interface IngestedPixelLayer {
  readonly kind: 'pixel';
  readonly name: string;
  readonly blendMode: string;
  readonly opacity: number;
  readonly fillOpacity: number;
  readonly clipping: boolean;
  readonly visible: boolean;
  readonly bounds: { x: number; y: number; width: number; height: number };
  /** Straight RGBA8 for the layer bounds, or null if empty/section. */
  readonly rgba: Uint8ClampedArray | null;
  /**
   * Full-document A8 user mask (PSD channel −2), or null if none.
   * Exterior filled with mask defaultColor (usually 255 = reveal).
   */
  readonly maskA8?: Uint8Array | null;
  /** PSD mask density 0..=255 when present. */
  readonly maskDensity?: number | null;
  /** PSD mask feather in px when present. */
  readonly maskFeather?: number | null;
  /**
   * Layer-style JSON for ImportLayerStyle on open.
   * Prefer `psyS` (Psyclone snapshot); fall back to shallow lfx2/lmfx map.
   * Raw lfx2 also lands in PreserveBag for re-emit.
   */
  readonly styleJson?: string | null;
  /** Provenance note when style came from lfx2 shallow map (not psyS). */
  readonly styleSource?: 'psyS' | 'lfx2' | null;
  /** Stable owner id for PreserveBag layer attachment (layer index name). */
  readonly preserveOwnerId?: string;
}

export interface IngestedGroup {
  readonly kind: 'group';
  readonly name: string;
  readonly blendMode: string;
  readonly opacity: number;
  readonly open: boolean;
  readonly children: IngestedNode[];
}

export type IngestedNode = IngestedPixelLayer | IngestedGroup;

/** Document-level alpha/spot from composite (**P3-24**). */
export interface IngestedExtraChannel {
  readonly name: string;
  readonly kind: 'alpha' | 'spot';
  readonly a8: Uint8Array;
  readonly solidity?: number;
  readonly colorRgb?: readonly [number, number, number];
}

export interface IngestedDocument {
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly colorMode: string;
  readonly hasRealMergedData: boolean | null;
  readonly roots: IngestedNode[];
  readonly compositeRgba: Uint8ClampedArray | null;
  readonly notes: readonly string[];
  /**
   * Unmodelled tagged-block bytes for Phase 4 re-emit (**P4-01**).
   * Never put into React/Zustand — host holds bag for write path only.
   */
  readonly preserve: PreserveBag;
  /** Count of opaque blocks (diagnostics). */
  readonly preserveCount: number;
  /** Document-level alpha/spot planes from composite + IR 1006. */
  readonly extraChannels?: readonly IngestedExtraChannel[];
  /** Layer comps from IR 1065 when present (**P6-14**). */
  readonly layerComps?: readonly {
    readonly id: number;
    readonly name: string;
    readonly capturedInfo: number;
    readonly comment?: string;
  }[];
  /**
   * Per pixel-layer (file bottom→top order matching collectPixelLayers) enable
   * map: layerIndex → (compId → enabled). From `cmls` in `shmd` when present.
   */
  readonly layerCompEnables?: readonly {
    readonly layerIndex: number;
    readonly enabledByComp: ReadonlyMap<number, boolean>;
  }[];
  /** Artboards from `artd` / per-layer `artb` (**P6-15** progressive). */
  readonly artboards?: readonly ArtboardExport[];
  /**
   * layer **name** → artboard id from open/close nesting in file order.
   * Host remaps names → mirror ids after open (**P6-15**).
   */
  readonly artboardMembershipByName?: ReadonlyMap<string, string>;
}

/**
 * Light opaque collect — **no** descriptor parse (avoids OOM on large PSDs).
 * Keeps references to existing tagged-block views; does not copy payloads.
 * Keys already modelled (styles/SO/vector) stay out of the bag.
 */
function collectPreserveBag(layers: readonly PsdLayerRecord[]): PreserveBag {
  let bag = emptyPreserveBag();
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (!layer) continue;
    const other: Record<string, Uint8Array> = {};
    for (const [key, raw] of Object.entries(layer.taggedBlocks)) {
      // Fully modelled writer keys — never opaque.
      if (MODELLED_TAGGED_KEYS.has(key)) continue;
      // Shallow-mapped styles: keep raw for PS re-emit (do not drop).
      if (SHALLOW_REEMIT_TAGGED_KEYS.has(key)) {
        other[key] = raw;
        continue;
      }
      // SO / vector / psyS handled elsewhere — skip heavy unmodelled prefixes.
      if (
        key === 'psyS' ||
        key.startsWith('SoL') ||
        key === 'lnk2' ||
        key === 'lnkE' ||
        key === 'lnkD' ||
        key.startsWith('v')
      ) {
        continue;
      }
      other[key] = raw;
    }
    if (Object.keys(other).length === 0) continue;
    const owner = `layer:${i}:${layer.unicodeName ?? layer.name}`;
    bag = bagFromTier3Other(other, owner, bag);
  }
  return bag;
}

/** Read + structure a PSD buffer into an ingested document. */
export function ingestPsd(buf: ArrayBufferView | ArrayBuffer): IngestedDocument {
  const r = readPsdTier2(buf);
  // P4-01: light preserve bag (references only — no enrichTier3 descriptor pass).
  const bag = collectPreserveBag(r.layers);
  const tree = layersToTree(r.layers);
  const notes = [...r.notes];
  const pc = countOpaque(bag);
  if (pc > 0) {
    notes.push(`preserve: ${pc} opaque tagged block(s)`);
  }
  const dw = r.header.width;
  const dh = r.header.height;
  let maskLayers = 0;
  let styleLayers = 0;
  let lfx2Layers = 0;
  const roots = tree.map((n) =>
    nodeToIngested(
      n,
      dw,
      dh,
      () => {
        maskLayers += 1;
      },
      (src) => {
        styleLayers += 1;
        if (src === 'lfx2') lfx2Layers += 1;
      },
    ),
  );
  if (maskLayers > 0) {
    notes.push(`layer masks: ${maskLayers}`);
  }
  if (styleLayers > 0) {
    notes.push(
      lfx2Layers > 0
        ? `styles: ${styleLayers} (${lfx2Layers} from lfx2 shallow map)`
        : `psyS styles: ${styleLayers}`,
    );
  }
  const lfxPreserve = bag.blocks.filter((b) => SHALLOW_REEMIT_TAGGED_KEYS.has(b.key)).length;
  if (lfxPreserve > 0) {
    notes.push(`preserve lfx raw: ${lfxPreserve}`);
  }
  if (r.extraChannels.length > 0) {
    notes.push(`extra channels: ${r.extraChannels.length}`);
  }
  // P6-14: per-layer cmls enables aligned to pixel-layer index (sectionDivider null).
  const layerCompEnables: {
    layerIndex: number;
    enabledByComp: Map<number, boolean>;
  }[] = [];
  let pixelIdx = 0;
  for (const L of r.layers) {
    if (L.sectionDivider != null) continue;
    const shmd = L.taggedBlocks['shmd'];
    if (shmd) {
      const cmls = extractCmlsFromShmd(shmd);
      if (cmls) {
        const d = decodeLayerCmls(cmls);
        if (d && d.enabledByComp.size > 0) {
          layerCompEnables.push({
            layerIndex: pixelIdx,
            enabledByComp: d.enabledByComp,
          });
        }
      }
    }
    pixelIdx += 1;
  }
  if (layerCompEnables.length > 0) {
    notes.push(`layer comps cmls: ${layerCompEnables.length} layer(s)`);
  }
  // P6-15: artboards from artd / artb tagged blocks (progressive decode).
  const artboards = collectArtboardsFromTagged(r.layers);
  if (artboards.length > 0) {
    notes.push(`artboards: ${artboards.length} (artb/artd)`);
  }
  const artboardMembershipByName =
    artboards.length > 0
      ? collectMembershipFromLayerOrder(r.layers, artboards)
      : new Map<string, string>();
  if (artboardMembershipByName.size > 0) {
    notes.push(`artboard members: ${artboardMembershipByName.size} by name`);
  }
  return {
    width: dw,
    height: dh,
    depth: r.header.depth,
    colorMode: r.header.colorMode,
    hasRealMergedData: r.hasRealMergedData,
    roots,
    compositeRgba: r.compositeRgba,
    notes,
    preserve: bag,
    preserveCount: pc,
    extraChannels: r.extraChannels.map((c) => ({
      name: c.name,
      kind: c.kind,
      a8: c.a8,
      solidity: c.solidity,
      colorRgb: c.colorRgb,
    })),
    layerComps: r.layerComps.length > 0 ? r.layerComps : undefined,
    layerCompEnables: layerCompEnables.length > 0 ? layerCompEnables : undefined,
    artboards: artboards.length > 0 ? artboards : undefined,
    artboardMembershipByName:
      artboardMembershipByName.size > 0 ? artboardMembershipByName : undefined,
  };
}

function nodeToIngested(
  n: LayerTreeNode,
  docW: number,
  docH: number,
  onMask: () => void,
  onStyle: (src: 'psyS' | 'lfx2') => void,
): IngestedNode {
  if (n.kind === 'group') {
    return {
      kind: 'group',
      name: n.name,
      blendMode: n.blendMode === 'pass' ? 'pass' : n.blendMode,
      opacity: n.opacity,
      open: n.open,
      children: n.children.map((c) => nodeToIngested(c, docW, docH, onMask, onStyle)),
    };
  }
  const px = layerToPixel(n.layer);
  const maskA8 = assembleUserMaskA8(n.layer, docW, docH);
  const maskDensity = n.layer.mask?.density ?? null;
  const maskFeather = n.layer.mask?.feather ?? null;
  if (maskA8) onMask();
  const base = {
    ...px,
    maskA8: maskA8 ?? null,
    maskDensity,
    maskFeather,
  };
  const psy = extractPsyStyleJson(n.layer);
  if (psy) {
    onStyle('psyS');
    return { ...base, styleJson: psy, styleSource: 'psyS' as const };
  }
  const lfx = extractLfx2StyleJson(n.layer);
  if (lfx) {
    onStyle('lfx2');
    return { ...base, styleJson: lfx.json, styleSource: 'lfx2' as const };
  }
  return { ...base, styleJson: null, styleSource: null };
}

/**
 * UTF-8 decoder. Present in browsers and Node, absent from the ES2023 lib
 * this package typechecks against (it is not a DOM package).
 */
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(input?: Uint8Array): string;
}

/** Decode `psyS` tagged block to UTF-8 JSON string. */
export function extractPsyStyleJson(L: PsdLayerRecord): string | null {
  const raw = L.taggedBlocks['psyS'];
  if (!raw || raw.length < 2) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(raw);
    // Adversarial: must parse as object with optional style fields.
    const v = JSON.parse(text) as unknown;
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
    return text;
  } catch {
    return null;
  }
}

function layerToPixel(L: PsdLayerRecord): IngestedPixelLayer {
  const width = Math.max(0, L.right - L.left);
  const height = Math.max(0, L.bottom - L.top);
  const rgba = width > 0 && height > 0 ? assembleLayerRgba(L, width, height) : null;
  return {
    kind: 'pixel',
    name: L.unicodeName ?? L.name,
    blendMode: L.blendMode,
    opacity: L.opacity,
    fillOpacity: 255,
    clipping: L.clipping,
    visible: L.visible,
    bounds: { x: L.left, y: L.top, width, height },
    rgba,
    // maskA8 / styleJson filled by nodeToIngested.
    maskA8: null,
    styleJson: null,
  };
}

/** Place channel −2 into a full-canvas A8 mask using the mask record bounds. */
export function assembleUserMaskA8(
  L: PsdLayerRecord,
  docW: number,
  docH: number,
): Uint8Array | null {
  if (!L.mask || docW < 1 || docH < 1) return null;
  const plane = L.channelData['-2'];
  const mw = Math.max(0, L.mask.right - L.mask.left);
  const mh = Math.max(0, L.mask.bottom - L.mask.top);
  if (!plane || mw < 1 || mh < 1 || plane.length < mw * mh) return null;
  const def = L.mask.defaultColor & 0xff;
  const out = new Uint8Array(docW * docH);
  out.fill(def);
  for (let y = 0; y < mh; y++) {
    const dy = L.mask.top + y;
    if (dy < 0 || dy >= docH) continue;
    for (let x = 0; x < mw; x++) {
      const dx = L.mask.left + x;
      if (dx < 0 || dx >= docW) continue;
      out[dy * docW + dx] = plane[y * mw + x] ?? def;
    }
  }
  return out;
}

/**
 * Build RGBA only when real raster channels exist.
 * Vector / empty shape layers often have no R/G/B data — inventing opaque
 * black/white rectangles for them is a fidelity lie (peer: "white squares").
 */
function assembleLayerRgba(
  L: PsdLayerRecord,
  width: number,
  height: number,
): Uint8ClampedArray | null {
  const n = width * height;
  const r = L.channelData['0'];
  const g = L.channelData['1'];
  const b = L.channelData['2'];
  const a = L.channelData['-1'];
  const hasRgb =
    (r !== undefined && r.length >= n) ||
    (g !== undefined && g.length >= n) ||
    (b !== undefined && b.length >= n);
  const hasAlpha = a !== undefined && a.length >= n;
  // No raster payload → skip (do not synthesise opaque fills).
  if (!hasRgb && !hasAlpha) {
    return null;
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    out[o] = r?.[i] ?? 0;
    out[o + 1] = g?.[i] ?? 0;
    out[o + 2] = b?.[i] ?? 0;
    // Missing alpha: PS treats as opaque only when colour channels exist.
    out[o + 3] = hasAlpha ? (a![i] ?? 0) : hasRgb ? 255 : 0;
  }
  return out;
}

/** JSON-safe summary (no TypedArray) for tests / feed. */
export function ingestedSummary(doc: IngestedDocument): unknown {
  const walk = (nodes: IngestedNode[]): unknown[] =>
    nodes.map((n) => {
      if (n.kind === 'group') {
        return {
          kind: 'group',
          name: n.name,
          blendMode: n.blendMode,
          opacity: n.opacity,
          open: n.open,
          children: walk(n.children),
        };
      }
      return {
        kind: 'pixel',
        name: n.name,
        blendMode: n.blendMode,
        opacity: n.opacity,
        clipping: n.clipping,
        visible: n.visible,
        bounds: n.bounds,
        hasPixels: n.rgba !== null && n.rgba.length > 0,
      };
    });
  return {
    width: doc.width,
    height: doc.height,
    depth: doc.depth,
    colorMode: doc.colorMode,
    roots: walk(doc.roots),
  };
}
