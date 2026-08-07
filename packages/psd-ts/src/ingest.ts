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
  type PreserveBag,
} from './preserve.js';
import type { LayerTreeNode, PsdLayerRecord } from './read/tier2.js';
import { layersToTree, readPsdTier2 } from './read/tier2.js';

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
      if (MODELLED_TAGGED_KEYS.has(key)) continue;
      // Style / SO / vector prefixes handled as modelled in tier3 — skip heavy keys.
      if (
        key === 'lfx2' ||
        key === 'lmfx' ||
        key === 'lfxs' ||
        key === 'lrFX' ||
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
  return {
    width: r.header.width,
    height: r.header.height,
    depth: r.header.depth,
    colorMode: r.header.colorMode,
    hasRealMergedData: r.hasRealMergedData,
    roots: tree.map(nodeToIngested),
    compositeRgba: r.compositeRgba,
    notes,
    preserve: bag,
    preserveCount: pc,
  };
}

function nodeToIngested(n: LayerTreeNode): IngestedNode {
  if (n.kind === 'group') {
    return {
      kind: 'group',
      name: n.name,
      blendMode: n.blendMode === 'pass' ? 'pass' : n.blendMode,
      opacity: n.opacity,
      open: n.open,
      children: n.children.map(nodeToIngested),
    };
  }
  return layerToPixel(n.layer);
}

function layerToPixel(L: PsdLayerRecord): IngestedPixelLayer {
  const width = Math.max(0, L.right - L.left);
  const height = Math.max(0, L.bottom - L.top);
  const rgba =
    width > 0 && height > 0 ? assembleLayerRgba(L, width, height) : null;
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
  };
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