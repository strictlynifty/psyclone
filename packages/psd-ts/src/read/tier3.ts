/**
 * PSD Tier 3 read — **P3-28**, `07` section 3.
 *
 * Interprets tagged blocks already captured by Tier 2:
 * - `lfx2` / `lmfx` / `lfxs` layer styles (via descriptor reader)
 * - `SoLd` / `SoLE` smart object descriptors
 * - `vmsk` / `vsms` vector masks, `vstk` stroke, path keys
 *
 * Opaque preservation: unknown keys stay as raw bytes on the layer.
 */

import { readDescriptor, type DescValue } from '../descriptor/read.js';
import type { PsdLayerRecord, PsdTier2Result } from './tier2.js';
import { readPsdTier2 } from './tier2.js';

export type Tier3StyleBlock = {
  readonly key: 'lfx2' | 'lmfx' | 'lfxs' | string;
  readonly descriptor: DescValue | null;
  readonly raw: Uint8Array;
  readonly parseError?: string;
};

export type Tier3SmartObject = {
  readonly key: 'SoLd' | 'SoLE' | string;
  readonly descriptor: DescValue | null;
  readonly raw: Uint8Array;
  readonly identifier?: string;
  readonly parseError?: string;
};

export type Tier3VectorData = {
  readonly key: string;
  readonly raw: Uint8Array;
  /** Path records when we can decode the header; else null. */
  readonly pathRecordCount: number | null;
  /** Descriptor parse for vstk/vscg/vogk when present. */
  readonly descriptor: DescValue | null;
  readonly parseError?: string;
};

export interface PsdTier3LayerExtras {
  readonly styles: readonly Tier3StyleBlock[];
  readonly smartObjects: readonly Tier3SmartObject[];
  readonly vectors: readonly Tier3VectorData[];
  /** All other tagged keys preserved as raw. */
  readonly otherTagged: Readonly<Record<string, Uint8Array>>;
}

export interface PsdTier3Result extends PsdTier2Result {
  readonly tier3: readonly PsdTier3LayerExtras[];
  readonly tier3Notes: readonly string[];
}

const STYLE_KEYS = new Set(['lfx2', 'lmfx', 'lfxs', 'lrFX']);
const SO_KEYS = new Set(['SoLd', 'SoLE', 'lnk2', 'lnkE', 'lnkD']);
const VECTOR_KEYS = new Set(['vmsk', 'vsms', 'vstk', 'vscg', 'vogk', 'vmsk', 'vsms']);

function tryReadDescriptor(raw: Uint8Array): { value: DescValue | null; error?: string } {
  try {
    // Some tagged blocks prefix version u32 before descriptor.
    if (raw.byteLength < 4) return { value: null, error: 'too short' };
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    // Try at 0, then after u32 version (common for lfx2/SoLd).
    for (const start of [0, 4, 8]) {
      if (start >= raw.byteLength) break;
      try {
        const { value } = readDescriptor(raw.subarray(start));
        if (value && value.t === 'Objc') return { value };
      } catch {
        /* try next offset */
      }
    }
    // Last resort: full buffer
    const { value } = readDescriptor(raw);
    return { value };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : String(e) };
  }
}

function extractIdentifier(desc: DescValue | null): string | undefined {
  if (!desc || desc.t !== 'Objc') return undefined;
  for (const it of desc.items) {
    if ((it.key === 'Idnt' || it.key === 'placedLayerIdentifyer' || it.key === 'Idnt') && it.value.t === 'str') {
      return it.value.v;
    }
  }
  return undefined;
}

/** Count path records in a vmsk-style block (each record 26 bytes after 8-byte header). */
function pathRecordCount(raw: Uint8Array): number | null {
  if (raw.byteLength < 8) return null;
  // Photoshop path: first u16 = future, then records of 26 bytes.
  const body = raw.byteLength - 8;
  if (body < 0) return null;
  return Math.floor(body / 26);
}

/**
 * Enrich a Tier 2 result with Tier 3 interpretations.
 */
export function enrichTier3(tier2: PsdTier2Result): PsdTier3Result {
  const notes: string[] = [];
  const tier3: PsdTier3LayerExtras[] = tier2.layers.map((layer) => parseLayerTier3(layer, notes));
  return { ...tier2, tier3, tier3Notes: notes };
}

export function parseLayerTier3(layer: PsdLayerRecord, notes: string[] = []): PsdTier3LayerExtras {
  const styles: Tier3StyleBlock[] = [];
  const smartObjects: Tier3SmartObject[] = [];
  const vectors: Tier3VectorData[] = [];
  const otherTagged: Record<string, Uint8Array> = {};

  for (const [key, raw] of Object.entries(layer.taggedBlocks)) {
    if (STYLE_KEYS.has(key)) {
      const { value, error } = tryReadDescriptor(raw);
      if (error) notes.push(`layer "${layer.name}" ${key}: ${error}`);
      styles.push({
        key,
        descriptor: value,
        raw,
        parseError: error,
      });
    } else if (
      key === 'SoLd' ||
      key === 'SoLE' ||
      key.startsWith('SoL') ||
      key === 'lnk2' ||
      key === 'lnkE' ||
      key === 'lnkD' ||
      SO_KEYS.has(key)
    ) {
      const { value, error } = tryReadDescriptor(raw);
      if (error && key.startsWith('So')) notes.push(`layer "${layer.name}" ${key}: ${error}`);
      smartObjects.push({
        key,
        descriptor: value,
        raw,
        identifier: extractIdentifier(value),
        parseError: error,
      });
    } else if (VECTOR_KEYS.has(key) || key.startsWith('v')) {
      const isPathMask = key === 'vmsk' || key === 'vsms';
      const isDescVector =
        key === 'vstk' || key === 'vscg' || key === 'vogk' || key === 'vogk';
      let descriptor: DescValue | null = null;
      let parseError: string | undefined;
      if (isDescVector) {
        const r = tryReadDescriptor(raw);
        descriptor = r.value;
        parseError = r.error;
        if (parseError) notes.push(`layer "${layer.name}" ${key}: ${parseError}`);
      }
      vectors.push({
        key,
        raw,
        pathRecordCount: isPathMask ? pathRecordCount(raw) : null,
        descriptor,
        parseError,
      });
    } else {
      otherTagged[key] = raw;
    }
  }

  return { styles, smartObjects, vectors, otherTagged };
}

/**
 * Full Tier 3 read: Tier 2 + tagged-block interpretation.
 */
export function readPsdTier3(buf: ArrayBufferView | ArrayBuffer): PsdTier3Result {
  const tier2 = readPsdTier2(buf);
  return enrichTier3(tier2);
}

/**
 * Summarize tier3 extras for diagnostics / tests.
 */
export function tier3Summary(r: PsdTier3Result): {
  layersWithStyles: number;
  layersWithSmartObjects: number;
  layersWithVectors: number;
  styleKeys: string[];
  soKeys: string[];
  vectorKeys: string[];
  notes: number;
} {
  let layersWithStyles = 0;
  let layersWithSmartObjects = 0;
  let layersWithVectors = 0;
  const styleKeys = new Set<string>();
  const soKeys = new Set<string>();
  const vectorKeys = new Set<string>();
  for (const t of r.tier3) {
    if (t.styles.length) layersWithStyles++;
    if (t.smartObjects.length) layersWithSmartObjects++;
    if (t.vectors.length) layersWithVectors++;
    for (const s of t.styles) styleKeys.add(s.key);
    for (const s of t.smartObjects) soKeys.add(s.key);
    for (const v of t.vectors) vectorKeys.add(v.key);
  }
  return {
    layersWithStyles,
    layersWithSmartObjects,
    layersWithVectors,
    styleKeys: [...styleKeys].sort(),
    soKeys: [...soKeys].sort(),
    vectorKeys: [...vectorKeys].sort(),
    notes: r.tier3Notes.length,
  };
}

/** True when any layer carries Tier-3 style/SO/vector extras. */
export function hasTier3Content(r: PsdTier3Result): boolean {
  const s = tier3Summary(r);
  return (
    s.layersWithStyles + s.layersWithSmartObjects + s.layersWithVectors > 0
  );
}