/**
 * Host-side Indexed / Bitmap quantise — **P6-13**.
 * Mirrors `psyclone-core` `color/indexed.rs` (nearest + Floyd–Steinberg + Bayer).
 * Pure TS; Rule 2 — no React, no core handles.
 */

export type Rgb = readonly [number, number, number];

/** Compact RGB palette (length = color count, max 256). */
export type HostPalette = Rgb[];

export type IndexedDither = 'none' | 'floydSteinberg';
export type PaletteSource = 'gray' | 'adaptive' | 'custom';
export type BitmapMethod = 'threshold' | 'bayer' | 'halftone';

export interface IndexedOptions {
  readonly colors: number;
  readonly dither: IndexedDither;
  readonly source: PaletteSource;
  /** When source is custom, use this palette (clamped to `colors`). */
  readonly custom?: HostPalette;
}

export interface BitmapOptions {
  readonly threshold: number;
  readonly method: BitmapMethod;
  /**
   * Halftone cell size in px (frequency proxy). Default 8.
   * Classical screen residual — round dots on a rotated lattice (default 45°).
   */
  readonly cellSize?: number;
  /** Screen angle degrees (default 45). */
  readonly angleDeg?: number;
}

/** Gray ramp of `n` levels (n∈[2,256]). */
export function buildGrayPalette(n: number): HostPalette {
  const count = clampColors(n);
  const out: Rgb[] = [];
  for (let i = 0; i < count; i++) {
    const v = count === 1 ? 0 : Math.round((i * 255) / (count - 1));
    out.push([v, v, v]);
  }
  return out;
}

/**
 * Adaptive palette from image: 5-bit bucket frequencies, top-N colours.
 * Falls back to gray ramp when no opaque samples.
 */
export function buildAdaptivePalette(
  rgba: Uint8Array,
  n: number,
  width: number,
  height: number,
): HostPalette {
  const count = clampColors(n);
  const pixels = Math.min(width * height, Math.floor(rgba.length / 4));
  if (pixels < 1) return buildGrayPalette(count);

  const buckets = new Map<number, { r: number; g: number; b: number; c: number }>();
  for (let i = 0; i < pixels; i++) {
    const o = i * 4;
    if ((rgba[o + 3] ?? 0) < 8) continue;
    const r = rgba[o]!;
    const g = rgba[o + 1]!;
    const b = rgba[o + 2]!;
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r;
      prev.g += g;
      prev.b += b;
      prev.c += 1;
    } else {
      buckets.set(key, { r, g, b, c: 1 });
    }
  }

  const cols = [...buckets.values()]
    .map((v) => ({
      r: Math.round(v.r / v.c),
      g: Math.round(v.g / v.c),
      b: Math.round(v.b / v.c),
      c: v.c,
    }))
    .sort((a, b) => b.c - a.c);

  if (cols.length === 0) return buildGrayPalette(count);

  const out: Rgb[] = [];
  for (let i = 0; i < count; i++) {
    if (i < cols.length) {
      const c = cols[i]!;
      out.push([c.r & 255, c.g & 255, c.b & 255]);
    } else {
      // Pad with last colour (stable for nearest search).
      const last = out[out.length - 1] ?? [0, 0, 0];
      out.push(last);
    }
  }
  return out;
}

export function clampColors(n: number): number {
  if (!Number.isFinite(n)) return 16;
  return Math.min(256, Math.max(2, Math.round(n)));
}

export function resolvePalette(
  rgba: Uint8Array,
  width: number,
  height: number,
  opts: IndexedOptions,
): HostPalette {
  const n = clampColors(opts.colors);
  if (opts.source === 'custom' && opts.custom && opts.custom.length > 0) {
    const base = opts.custom.slice(0, n);
    while (base.length < n) {
      base.push(base[base.length - 1] ?? [0, 0, 0]);
    }
    return base;
  }
  if (opts.source === 'adaptive') {
    return buildAdaptivePalette(rgba, n, width, height);
  }
  return buildGrayPalette(n);
}

function nearestIndex(r: number, g: number, b: number, palette: HostPalette): number {
  let best = 0;
  let bestD = Number.POSITIVE_INFINITY;
  for (let pi = 0; pi < palette.length; pi++) {
    const c = palette[pi]!;
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = pi;
      if (d === 0) break;
    }
  }
  return best;
}

/** Nearest-colour quantise → indices. */
export function quantizeNearest(
  rgba: Uint8Array,
  width: number,
  height: number,
  palette: HostPalette,
): Uint8Array {
  const n = width * height;
  const indices = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    indices[i] = nearestIndex(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!, palette);
  }
  return indices;
}

/** Floyd–Steinberg error diffusion (sRGB 8-bit). */
export function quantizeFloydSteinberg(
  rgba: Uint8Array,
  width: number,
  height: number,
  palette: HostPalette,
): Uint8Array {
  const w = width;
  const h = height;
  const n = w * h;
  const indices = new Uint8Array(n);
  if (n === 0 || rgba.length < n * 4 || palette.length === 0) return indices;

  const rbuf = new Float32Array(n);
  const gbuf = new Float32Array(n);
  const bbuf = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    rbuf[i] = rgba[o]!;
    gbuf[i] = rgba[o + 1]!;
    bbuf[i] = rgba[o + 2]!;
  }

  const diffuse = (
    xx: number,
    yy: number,
    er: number,
    eg: number,
    eb: number,
    wr: number,
  ): void => {
    if (xx < 0 || yy < 0 || xx >= w || yy >= h) return;
    const j = yy * w + xx;
    rbuf[j]! += er * wr;
    gbuf[j]! += eg * wr;
    bbuf[j]! += eb * wr;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const r = Math.min(255, Math.max(0, rbuf[i]!));
      const g = Math.min(255, Math.max(0, gbuf[i]!));
      const b = Math.min(255, Math.max(0, bbuf[i]!));
      const best = nearestIndex(r, g, b, palette);
      indices[i] = best;
      const pc = palette[best]!;
      const er = r - pc[0];
      const eg = g - pc[1];
      const eb = b - pc[2];
      diffuse(x + 1, y, er, eg, eb, 7 / 16);
      diffuse(x - 1, y + 1, er, eg, eb, 3 / 16);
      diffuse(x, y + 1, er, eg, eb, 5 / 16);
      diffuse(x + 1, y + 1, er, eg, eb, 1 / 16);
    }
  }
  return indices;
}

/** Expand indices through palette to RGBA8 (preserves source alpha). */
export function indicesToRgba(
  indices: Uint8Array,
  palette: HostPalette,
  srcRgba: Uint8Array,
): Uint8Array {
  const n = indices.length;
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = palette[indices[i]!] ?? [0, 0, 0];
    const o = i * 4;
    out[o] = c[0];
    out[o + 1] = c[1];
    out[o + 2] = c[2];
    out[o + 3] = srcRgba[o + 3] ?? 255;
  }
  return out;
}

/** Full Indexed apply: resolve palette → quantise → expand. */
export function applyIndexed(
  rgba: Uint8Array,
  width: number,
  height: number,
  opts: IndexedOptions,
): { rgba: Uint8Array; palette: HostPalette; colors: number } {
  const palette = resolvePalette(rgba, width, height, opts);
  const indices =
    opts.dither === 'floydSteinberg'
      ? quantizeFloydSteinberg(rgba, width, height, palette)
      : quantizeNearest(rgba, width, height, palette);
  return {
    rgba: indicesToRgba(indices, palette, rgba),
    palette,
    colors: palette.length,
  };
}

/** Bayer 4×4 ordered dither map (0..15) × 16 → 0..240. */
export function bayer4Threshold(x: number, y: number): number {
  const M = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ] as const;
  return M[y & 3]![x & 3]! * 16;
}

/**
 * Round-dot halftone on a rotated square lattice.
 * Cell size controls frequency; angleDeg rotates the screen; threshold biases fill.
 */
export function applyHalftone(
  rgba: Uint8Array,
  width: number,
  height: number,
  cellSize: number,
  angleDeg: number,
  thresholdBias: number,
): Uint8Array {
  const n = width * height;
  const out = new Uint8Array(n * 4);
  const cell = Math.max(2, Math.min(64, Math.round(cellSize)));
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Max distance from cell centre to corner of square cell.
  const maxR = (cell * Math.SQRT1_2) || 1;
  const bias = (Math.min(255, Math.max(0, thresholdBias)) - 128) / 255;

  for (let row = 0; row < height; row++) {
    for (let x = 0; x < width; x++) {
      const i = row * width + x;
      const o = i * 4;
      const y =
        0.299 * (rgba[o] ?? 0) +
        0.587 * (rgba[o + 1] ?? 0) +
        0.114 * (rgba[o + 2] ?? 0);
      // Rotate into screen space.
      const xr = x * cos + row * sin;
      const yr = -x * sin + row * cos;
      // Distance to nearest cell centre.
      const cx = Math.floor(xr / cell) * cell + cell / 2;
      const cy = Math.floor(yr / cell) * cell + cell / 2;
      const dx = xr - cx;
      const dy = yr - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Lighter tone → larger white area (ink dots smaller). Normalize y 0..1.
      const tone = y / 255;
      // Dot radius grows as tone darkens; bias shifts mid-tone balance.
      const targetR = maxR * (1 - tone + bias);
      const ink = dist <= Math.max(0, targetR);
      const v = ink ? 0 : 255;
      out[o] = v;
      out[o + 1] = v;
      out[o + 2] = v;
      out[o + 3] = 255;
    }
  }
  return out;
}

/** 1-bit Bitmap apply. */
export function applyBitmap(
  rgba: Uint8Array,
  width: number,
  height: number,
  opts: BitmapOptions,
): Uint8Array {
  if (opts.method === 'halftone') {
    return applyHalftone(
      rgba,
      width,
      height,
      opts.cellSize ?? 8,
      opts.angleDeg ?? 45,
      opts.threshold,
    );
  }
  const n = width * height;
  const out = new Uint8Array(n * 4);
  const thr = Math.min(255, Math.max(0, Math.round(opts.threshold)));
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const y =
      0.299 * (rgba[o] ?? 0) +
      0.587 * (rgba[o + 1] ?? 0) +
      0.114 * (rgba[o + 2] ?? 0);
    let v: number;
    if (opts.method === 'bayer') {
      const x = i % width;
      const row = Math.floor(i / width);
      // Map luminance vs ordered threshold around mid; scale thr as bias.
      const t = bayer4Threshold(x, row) + (thr - 128);
      v = y >= t ? 255 : 0;
    } else {
      v = y >= thr ? 255 : 0;
    }
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
  return out;
}

/** Hex `#rrggbb` → Rgb. */
export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '').trim();
  if (h.length === 3) {
    const r = parseInt(h[0]! + h[0]!, 16);
    const g = parseInt(h[1]! + h[1]!, 16);
    const b = parseInt(h[2]! + h[2]!, 16);
    return [
      Number.isFinite(r) ? r : 0,
      Number.isFinite(g) ? g : 0,
      Number.isFinite(b) ? b : 0,
    ];
  }
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  ];
}

export function rgbToHex(c: Rgb): string {
  const p = (n: number) => n.toString(16).padStart(2, '0');
  return `#${p(c[0] & 255)}${p(c[1] & 255)}${p(c[2] & 255)}`;
}

/** Session defaults for dialog reopen. */
let lastIndexed: IndexedOptions = {
  colors: 16,
  dither: 'none',
  source: 'adaptive',
};

let lastBitmap: BitmapOptions = {
  threshold: 128,
  method: 'threshold',
  cellSize: 8,
  angleDeg: 45,
};

export function getLastIndexedOptions(): IndexedOptions {
  return { ...lastIndexed, custom: lastIndexed.custom ? [...lastIndexed.custom] : undefined };
}

export function setLastIndexedOptions(opts: IndexedOptions): void {
  lastIndexed = {
    colors: clampColors(opts.colors),
    dither: opts.dither,
    source: opts.source,
    custom: opts.custom ? [...opts.custom] : undefined,
  };
}

export function getLastBitmapOptions(): BitmapOptions {
  return { ...lastBitmap };
}

export function setLastBitmapOptions(opts: BitmapOptions): void {
  lastBitmap = {
    threshold: Math.min(255, Math.max(0, Math.round(opts.threshold))),
    method: opts.method,
    cellSize: opts.cellSize ?? 8,
    angleDeg: opts.angleDeg ?? 45,
  };
}
