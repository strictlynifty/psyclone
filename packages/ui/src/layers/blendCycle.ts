/**
 * Layer blend mode cycle — **P3** Arrange / Layer Style helpers.
 * PSD 4-char keys (canonical wire values).
 */

/** Common PSD blend keys used in the Layers panel. */
export const BLEND_CYCLE: readonly string[] = [
  'norm',
  'mul ',
  'scrn',
  'over',
  'diff',
  'smud',
  'div ',
  'idiv',
  'lbrn',
  'lddg',
  'lite',
  'colr',
  'lum ',
  'sat ',
  'hue ',
];

/** Normalize to 4-char key with trailing spaces. */
export function normalizeBlendKey(mode: string): string {
  return mode.padEnd(4, ' ').slice(0, 4);
}

/** Next blend mode in the cycle (wraps). */
export function nextBlendMode(current: string, reverse = false): string {
  const key = normalizeBlendKey(current);
  const list = BLEND_CYCLE.map((k) => normalizeBlendKey(k));
  let i = list.indexOf(key);
  if (i < 0) i = 0;
  if (reverse) {
    i = (i - 1 + list.length) % list.length;
  } else {
    i = (i + 1) % list.length;
  }
  return list[i]!;
}

/** Opacity 0–100 from string/number; null if invalid. */
export function parseOpacityPercent(
  raw: string | number | null | undefined,
): number | null {
  if (raw == null || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, Math.round(n)));
}
