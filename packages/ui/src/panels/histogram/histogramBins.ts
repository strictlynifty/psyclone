/**
 * Pure histogram bins from straight RGBA8 — **P3 / 01 §6**.
 * React may hold bins (256 numbers), never the source pixel buffer.
 */

export type HistogramChannel = 'rgb' | 'r' | 'g' | 'b' | 'luma' | 'a';

export interface HistogramResult {
  readonly bins: Uint32Array; // length 256
  readonly total: number;
  readonly mean: number;
  readonly median: number;
  readonly stdDev: number;
  readonly min: number;
  readonly max: number;
  /** Cache level hint: 0 = full res (we always compute full for now). */
  readonly cacheLevel: number;
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, n));
}

/** Rec.709 luma byte from RGB. */
export function lumaByte(r: number, g: number, b: number): number {
  return clamp255(Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
}

/**
 * Compute 256-bin histogram for one channel (or luma).
 * Opaque-only when `skipTransparent` (default true).
 */
export function computeHistogram(
  rgba: Uint8Array | Uint8ClampedArray,
  channel: Exclude<HistogramChannel, 'rgb'>,
  skipTransparent = true,
): HistogramResult {
  const bins = new Uint32Array(256);
  const n = Math.floor(rgba.length / 4);
  let total = 0;
  let sum = 0;
  let min = 255;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = rgba[o + 3] ?? 0;
    if (skipTransparent && a === 0) continue;
    let v: number;
    if (channel === 'r') v = rgba[o] ?? 0;
    else if (channel === 'g') v = rgba[o + 1] ?? 0;
    else if (channel === 'b') v = rgba[o + 2] ?? 0;
    else if (channel === 'a') v = a;
    else {
      // luma
      v = clamp255(
        Math.round(
          0.2126 * (rgba[o] ?? 0) +
            0.7152 * (rgba[o + 1] ?? 0) +
            0.0722 * (rgba[o + 2] ?? 0),
        ),
      );
    }
    v = clamp255(v | 0);
    bins[v] = (bins[v] ?? 0) + 1;
    total += 1;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (total === 0) {
    return {
      bins,
      total: 0,
      mean: 0,
      median: 0,
      stdDev: 0,
      min: 0,
      max: 0,
      cacheLevel: 0,
    };
  }
  const mean = sum / total;
  let median = 0;
  let acc = 0;
  const half = total / 2;
  for (let i = 0; i < 256; i++) {
    acc += bins[i] ?? 0;
    if (acc >= half) {
      median = i;
      break;
    }
  }
  let varSum = 0;
  for (let i = 0; i < 256; i++) {
    const c = bins[i] ?? 0;
    if (c === 0) continue;
    const d = i - mean;
    varSum += c * d * d;
  }
  const stdDev = Math.sqrt(varSum / total);
  return {
    bins,
    total,
    mean,
    median,
    stdDev,
    min,
    max,
    cacheLevel: 0,
  };
}

/** Normalize bins to 0..1 for drawing (max = 1). */
export function normalizeBins(bins: Uint32Array): Float32Array {
  let m = 0;
  for (let i = 0; i < bins.length; i++) m = Math.max(m, bins[i] ?? 0);
  const out = new Float32Array(bins.length);
  if (m <= 0) return out;
  for (let i = 0; i < bins.length; i++) out[i] = (bins[i] ?? 0) / m;
  return out;
}

/** Paint histogram bars onto a 2d canvas (chrome only — bins, not pixels from doc). */
export function paintHistogramCanvas(
  canvas: HTMLCanvasElement,
  bins: Uint32Array,
  color = 'rgba(200,200,200,0.9)',
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, w, h);
  const norm = normalizeBins(bins);
  const barW = w / 256;
  ctx.fillStyle = color;
  for (let i = 0; i < 256; i++) {
    const bh = (norm[i] ?? 0) * (h - 2);
    if (bh < 0.5) continue;
    ctx.fillRect(i * barW, h - bh, Math.max(1, barW), bh);
  }
}
