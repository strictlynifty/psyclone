/**
 * Pure Colour Range preview for dialog thumbnail — Rule 2: no React state pixels.
 * Mirrors core `06` §3.8 chebyshev + optional localized falloff (approx for UI).
 */

export interface ColourRangePreviewOpts {
  readonly samples: readonly (readonly [number, number, number])[];
  readonly fuzziness: number;
  readonly invert: boolean;
  readonly sampleXy?: readonly (readonly [number, number])[];
  readonly localizedRange?: number;
  readonly preset?: string;
}

/** Rec.709 luminance 0..1. */
function lum709(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function hueSat(r: number, g: number, b: number): { h: number; s: number } {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;
  const s = max <= 1e-6 ? 0 : d / max;
  let h = 0;
  if (d > 1e-6) {
    if (Math.abs(max - rf) < 1e-6) h = 60 * (((gf - bf) / d) % 6);
    else if (Math.abs(max - gf) < 1e-6) h = 60 * ((bf - rf) / d + 2);
    else h = 60 * ((rf - gf) / d + 4);
  }
  if (h < 0) h += 360;
  return { h, s };
}

function hueWindow(h: number, s: number, centre: number, fuzz: number): number {
  if (s <= 0.1) return 0;
  let dh = Math.abs(h - centre);
  if (dh > 180) dh = 360 - dh;
  const half = 30 + (Math.min(200, Math.max(0, fuzz)) / 200) * 60;
  if (dh >= half) return 0;
  return Math.cos((dh / half) * (Math.PI / 2));
}

function presetCoverage(
  r: number,
  g: number,
  b: number,
  preset: string,
  fuzz: number,
): number {
  const p = preset.toLowerCase();
  const { h, s } = hueSat(r, g, b);
  const l = lum709(r, g, b);
  const sigma = 0.3;
  const wS = Math.exp(-(l * l) / (2 * sigma * sigma));
  const wM = Math.exp(-((l - 0.5) ** 2) / (2 * sigma * sigma));
  const wH = Math.exp(-((1 - l) ** 2) / (2 * sigma * sigma));
  switch (p) {
    case 'reds':
    case 'red':
      return hueWindow(h, s, 0, fuzz);
    case 'yellows':
    case 'yellow':
      return hueWindow(h, s, 60, fuzz);
    case 'greens':
    case 'green':
      return hueWindow(h, s, 120, fuzz);
    case 'cyans':
    case 'cyan':
      return hueWindow(h, s, 180, fuzz);
    case 'blues':
    case 'blue':
      return hueWindow(h, s, 240, fuzz);
    case 'magentas':
    case 'magenta':
      return hueWindow(h, s, 300, fuzz);
    case 'shadows':
    case 'shadow':
      return wS;
    case 'midtones':
    case 'midtone':
      return wM;
    case 'highlights':
    case 'highlight':
      return wH;
    case 'skin':
    case 'skintones': {
      // Rough YCbCr skin box soft score for preview only.
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const dcb = cb < 77 ? 77 - cb : cb > 127 ? cb - 127 : 0;
      const dcr = cr < 133 ? 133 - cr : cr > 173 ? cr - 173 : 0;
      const dist = Math.hypot(dcb, dcr);
      const soft = 1 + Math.min(200, Math.max(0, fuzz)) * 0.25;
      return Math.max(0, 1 - Math.min(1, dist / soft));
    }
    default:
      return 0;
  }
}

/**
 * Write grayscale preview into `out` (length width*height*4 RGBA).
 * White = selected. Pure over input `rgba` (straight RGBA8).
 */
export function renderColourRangePreview(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  out: Uint8ClampedArray,
  opts: ColourRangePreviewOpts,
): void {
  const n = width * height;
  const f = Math.min(200, Math.max(0, opts.fuzziness));
  const denom = f * (255 / 200);
  const samples = opts.samples.length > 0 ? opts.samples : [[0, 0, 0] as const];
  const rPct = Math.min(100, Math.max(0, opts.localizedRange ?? 0));
  const localized = rPct > 0;
  const diag = Math.hypot(width, height) || 1;
  const spatialDenom = localized ? (rPct / 100) * diag : 0;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const xy = opts.sampleXy ?? [];

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (o + 2 >= rgba.length || o + 3 >= out.length) break;
    const pr = rgba[o]!;
    const pg = rgba[o + 1]!;
    const pb = rgba[o + 2]!;
    let cov = 0;
    if (opts.preset && opts.preset.length > 0) {
      cov = presetCoverage(pr, pg, pb, opts.preset, f);
    } else {
      let dBest = Infinity;
      for (const s of samples) {
        const d = Math.max(
          Math.abs(pr - s[0]),
          Math.abs(pg - s[1]),
          Math.abs(pb - s[2]),
        );
        if (d < dBest) dBest = d;
      }
      cov =
        denom <= 0
          ? dBest < 0.5
            ? 1
            : 0
          : Math.max(0, Math.min(1, 1 - Math.min(1, dBest / denom)));
    }
    if (localized && spatialDenom > 1e-6) {
      const px = (i % width) + 0.5;
      const py = Math.floor(i / width) + 0.5;
      let rBest = Infinity;
      if (xy.length === 0) {
        rBest = Math.hypot(px - cx, py - cy);
      } else {
        for (const p of xy) {
          const rr = Math.hypot(px - p[0], py - p[1]);
          if (rr < rBest) rBest = rr;
        }
      }
      cov *= Math.max(0, Math.min(1, 1 - Math.min(1, rBest / spatialDenom)));
    }
    if (opts.invert) cov = 1 - cov;
    const v = Math.round(cov * 255);
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
}
