/**
 * Adobe `.cube` 3D LUT — **P3-19** client helpers (parse validation + menus).
 * Pixel apply runs in core via ApplyPaintFilter extra_json `{ cubeText }`.
 */

export type CubeLutHeader = {
  readonly title: string;
  readonly size: number;
  readonly dataLines: number;
  readonly ok: boolean;
  readonly reason?: string;
};

/**
 * Validate / summarize a `.cube` body without allocating the full lattice in JS.
 * Core does the real parse + trilinear apply.
 */
export function inspectCubeText(text: string): CubeLutHeader {
  let title = '';
  let size = 0;
  let dataLines = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const upper = line.toUpperCase();
    if (upper.startsWith('TITLE')) {
      const q0 = line.indexOf('"');
      const q1 = line.lastIndexOf('"');
      title =
        q0 >= 0 && q1 > q0
          ? line.slice(q0 + 1, q1)
          : line.split(/\s+/).slice(1).join(' ');
      continue;
    }
    if (upper.startsWith('LUT_3D_SIZE')) {
      const n = Number(line.split(/\s+/)[1]);
      if (!Number.isFinite(n) || n < 2 || n > 65) {
        return {
          title,
          size: 0,
          dataLines: 0,
          ok: false,
          reason: `LUT_3D_SIZE invalid (${line})`,
        };
      }
      size = Math.floor(n);
      continue;
    }
    if (upper.startsWith('LUT_1D')) {
      return {
        title,
        size: 0,
        dataLines: 0,
        ok: false,
        reason: '1D LUTs not supported',
      };
    }
    if (upper.startsWith('DOMAIN_')) continue;
    const parts = line.split(/\s+/);
    if (parts.length >= 3 && Number.isFinite(Number(parts[0]))) {
      dataLines += 1;
    }
  }
  if (size < 2) {
    return { title, size: 0, dataLines, ok: false, reason: 'LUT_3D_SIZE missing' };
  }
  const need = size * size * size;
  if (dataLines < need) {
    return {
      title,
      size,
      dataLines,
      ok: false,
      reason: `table short: ${dataLines}/${need} RGB triples`,
    };
  }
  return { title: title || 'Untitled', size, dataLines, ok: true };
}

/** Minimal identity size-2 cube for tests. */
export const IDENTITY_CUBE_2 = `TITLE "Identity2"
LUT_3D_SIZE 2
0.0 0.0 0.0
1.0 0.0 0.0
0.0 1.0 0.0
1.0 1.0 0.0
0.0 0.0 1.0
1.0 0.0 1.0
0.0 1.0 1.0
1.0 1.0 1.0
`;
