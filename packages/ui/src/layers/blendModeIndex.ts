/**
 * PSD 4CC blend mode → normative GPU/shader index — **05** §2.1.
 * Indices match composite.wgsl `BLEND_MODE` and ADR-019 permutation key.
 */

import { normalizeBlendKey } from './blendCycle.js';

/** Normative mode indices 0..=26 (Pass Through is not a blend function). */
const KEY_TO_INDEX: ReadonlyMap<string, number> = new Map([
  ['norm', 0],
  ['diss', 1],
  ['dark', 2],
  ['mul ', 3],
  ['idiv', 4],
  ['lbrn', 5],
  ['dkCl', 6],
  ['lite', 7],
  ['scrn', 8],
  ['div ', 9],
  ['lddg', 10],
  ['lgCl', 11],
  ['over', 12],
  ['sLit', 13],
  ['hLit', 14],
  ['vLit', 15],
  ['lLit', 16],
  ['pLit', 17],
  ['hMix', 18],
  ['diff', 19],
  ['smud', 20],
  ['fsub', 21],
  ['fdiv', 22],
  ['hue ', 23],
  ['sat ', 24],
  ['colr', 25],
  ['lum ', 26],
]);

/**
 * Map a PSD blend key (with or without trailing spaces) to shader mode index.
 * Unknown keys → Normal (0). Pass-through is not a leaf blend → 0.
 */
export function blendModeIndex(mode: string): number {
  const key = normalizeBlendKey(mode);
  if (key === 'pass') return 0;
  return KEY_TO_INDEX.get(key) ?? 0;
}

/** Inverse: index → 4CC (for tests / HUD). */
export function blendModeKeyFromIndex(index: number): string | null {
  for (const [k, i] of KEY_TO_INDEX) {
    if (i === index) return k;
  }
  return null;
}

export function knownBlendModeCount(): number {
  return KEY_TO_INDEX.size; // 27
}
