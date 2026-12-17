/**
 * Pattern store — **P3-30** Define Pattern.
 * Structure + optional tile cache live in this module singleton — **not** in
 * React/Zustand (Spine Rule 2: no pixels in React state).
 */

import { idSuffix } from '@psyclone/ui-state';

export interface PatternEntry {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly createdAtMs: number;
  /** Opaque host ref: layer id or 'document' for define-from-selection. */
  readonly sourceRef: string;
}

/** Module-local RGBA tiles keyed by pattern id (never exported to React state). */
const pixelTiles = new Map<string, Uint8ClampedArray>();

const patterns: PatternEntry[] = [];
const MAX = 32;
/** Cap tile size so define never parks a full 2k canvas here. */
export const MAX_PATTERN_EDGE = 256;

export function listPatterns(): readonly PatternEntry[] {
  return patterns.slice();
}

export function definePattern(
  entry: Omit<PatternEntry, 'id' | 'createdAtMs'>,
  /** Optional straight RGBA8 length width*height*4 — stored outside React. */
  rgba?: Uint8ClampedArray | Uint8Array | null,
): PatternEntry {
  const p: PatternEntry = {
    ...entry,
    id: `pat-${Date.now().toString(36)}-${idSuffix(4)}`,
    createdAtMs: Date.now(),
  };
  patterns.push(p);
  while (patterns.length > MAX) {
    const dropped = patterns.shift();
    if (dropped) pixelTiles.delete(dropped.id);
  }
  if (rgba && rgba.length >= p.width * p.height * 4) {
    pixelTiles.set(p.id, new Uint8ClampedArray(rgba));
  }
  return p;
}

export function getPatternPixels(id: string): Uint8ClampedArray | null {
  return pixelTiles.get(id) ?? null;
}

export function hasPatternPixels(id: string): boolean {
  return pixelTiles.has(id);
}

/** Last-used pattern id for Fill (panel selection). */
let lastUsedId: string | null = null;

export function setLastPatternId(id: string | null): void {
  lastUsedId = id;
}

export function getLastPatternId(): string | null {
  return lastUsedId;
}

/** Prefer last-used with pixels; else most recent with pixels. */
export function resolveFillPatternId(): string | null {
  if (lastUsedId && pixelTiles.has(lastUsedId)) return lastUsedId;
  for (let i = patterns.length - 1; i >= 0; i--) {
    const id = patterns[i]!.id;
    if (pixelTiles.has(id)) return id;
  }
  return null;
}

/**
 * Tile a pattern into a destination buffer (straight RGBA).
 * Returns false when no pixel tile is cached.
 */
export function fillRectWithPattern(
  dst: Uint8ClampedArray,
  dstW: number,
  dstH: number,
  patternId: string,
): boolean {
  const tile = pixelTiles.get(patternId);
  const meta = patterns.find((p) => p.id === patternId);
  if (!tile || !meta || meta.width < 1 || meta.height < 1) return false;
  const tw = meta.width;
  const th = meta.height;
  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const sx = x % tw;
      const sy = y % th;
      const si = (sy * tw + sx) * 4;
      const di = (y * dstW + x) * 4;
      dst[di] = tile[si]!;
      dst[di + 1] = tile[si + 1]!;
      dst[di + 2] = tile[si + 2]!;
      dst[di + 3] = tile[si + 3]!;
    }
  }
  return true;
}

export function deletePattern(id: string): boolean {
  const i = patterns.findIndex((p) => p.id === id);
  if (i < 0) return false;
  patterns.splice(i, 1);
  pixelTiles.delete(id);
  return true;
}

export function clearPatterns(): void {
  patterns.length = 0;
  pixelTiles.clear();
}

export function patternCount(): number {
  return patterns.length;
}

export function nextPatternName(existing: readonly string[] = patterns.map((p) => p.name)): string {
  let i = 1;
  while (existing.includes(`Pattern ${i}`)) i += 1;
  return `Pattern ${i}`;
}
