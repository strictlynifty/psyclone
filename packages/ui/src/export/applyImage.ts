/**
 * Apply Image channel math — **P3** polish (paint-host, no React pixels).
 * Pure helpers for blending source RGBA into destination via channel ops.
 */

export type ApplyChannel = 'rgb' | 'r' | 'g' | 'b' | 'gray';

export type ApplyBlending =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'add'
  | 'subtract'
  | 'difference';

function channelValue(
  r: number,
  g: number,
  b: number,
  ch: ApplyChannel,
): number {
  if (ch === 'r') return r;
  if (ch === 'g') return g;
  if (ch === 'b') return b;
  if (ch === 'gray') {
    // Rec.709 luminance (same as channel select).
    return Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  return -1; // rgb marker
}

function blend1(src: number, dst: number, mode: ApplyBlending): number {
  switch (mode) {
    case 'multiply':
      return Math.round((src * dst) / 255);
    case 'screen':
      return 255 - Math.round(((255 - src) * (255 - dst)) / 255);
    case 'add':
      return Math.min(255, src + dst);
    case 'subtract':
      return Math.max(0, dst - src);
    case 'difference':
      return Math.abs(src - dst);
    case 'normal':
    default:
      return src;
  }
}

/**
 * Apply source plane onto destination (straight RGBA, same length).
 * Opacity 0..100. Invert source optional. Out-of-band lengths → empty.
 */
export function applyImageRgba(
  dest: Uint8Array,
  source: Uint8Array,
  opts: {
    readonly channel: ApplyChannel;
    readonly blending: ApplyBlending;
    readonly opacity: number;
    readonly invert: boolean;
  },
): Uint8Array {
  const n = Math.min(dest.length, source.length);
  if (n < 4 || n % 4 !== 0) return new Uint8Array(0);
  const out = new Uint8Array(n);
  const op = Math.max(0, Math.min(100, opts.opacity)) / 100;
  for (let i = 0; i < n; i += 4) {
    let sr = source[i]!;
    let sg = source[i + 1]!;
    let sb = source[i + 2]!;
    const sa = source[i + 3]!;
    const dr = dest[i]!;
    const dg = dest[i + 1]!;
    const db = dest[i + 2]!;
    const da = dest[i + 3]!;
    if (opts.invert) {
      sr = 255 - sr;
      sg = 255 - sg;
      sb = 255 - sb;
    }
    let nr: number;
    let ng: number;
    let nb: number;
    if (opts.channel === 'rgb') {
      nr = blend1(sr, dr, opts.blending);
      ng = blend1(sg, dg, opts.blending);
      nb = blend1(sb, db, opts.blending);
    } else {
      const v = channelValue(sr, sg, sb, opts.channel);
      nr = blend1(v, dr, opts.blending);
      ng = blend1(v, dg, opts.blending);
      nb = blend1(v, db, opts.blending);
    }
    // Opacity mix toward dest; keep dest alpha.
    out[i] = Math.round(dr + (nr - dr) * op);
    out[i + 1] = Math.round(dg + (ng - dg) * op);
    out[i + 2] = Math.round(db + (nb - db) * op);
    out[i + 3] = da;
    void sa;
  }
  return out;
}
