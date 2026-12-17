/**
 * Colour Range preset keys — wire values for ColourRangeSelect.preset (`06` §3.8).
 */

export const COLOUR_RANGE_PRESETS = [
  { key: 'reds', label: 'Reds' },
  { key: 'yellows', label: 'Yellows' },
  { key: 'greens', label: 'Greens' },
  { key: 'cyans', label: 'Cyans' },
  { key: 'blues', label: 'Blues' },
  { key: 'magentas', label: 'Magentas' },
  { key: 'shadows', label: 'Shadows' },
  { key: 'midtones', label: 'Midtones' },
  { key: 'highlights', label: 'Highlights' },
  { key: 'skin', label: 'Skin Tones' },
] as const;

export type ColourRangePresetKey = (typeof COLOUR_RANGE_PRESETS)[number]['key'];

/** Pack RGB triples into the protocol `extra_rgb` byte array. */
export function packExtraRgb(
  samples: ReadonlyArray<readonly [number, number, number]>,
): number[] {
  const out: number[] = [];
  for (const s of samples) {
    out.push(s[0] & 255, s[1] & 255, s[2] & 255);
  }
  return out;
}

/** Parse #rrggbb (or rrggbb) to RGB triple. */
export function hexToRgbTriple(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 0, 0];
  const n = Number.parseInt(h, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
