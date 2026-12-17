/**
 * Average opaque RGB over a flat RGBA buffer (eyedropper sample size).
 * Rule 2: pure over bytes — no React, no store.
 */

export type SampleSize = 1 | 3 | 5 | 11 | 31;

export const SAMPLE_SIZES: readonly SampleSize[] = [1, 3, 5, 11, 31];

/**
 * Average R,G,B of pixels with alpha > 0. Returns null if no opaque samples.
 * `rgba` length must be width*height*4.
 */
export function averageOpaqueRgb(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] | null {
  if (width < 1 || height < 1) return null;
  const n = width * height;
  let r = 0;
  let g = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (o + 3 >= rgba.length) break;
    const a = rgba[o + 3]!;
    if (a === 0) continue;
    r += rgba[o]!;
    g += rgba[o + 1]!;
    b += rgba[o + 2]!;
    c += 1;
  }
  if (c === 0) return null;
  return [
    Math.round(r / c),
    Math.round(g / c),
    Math.round(b / c),
  ];
}

/** Document ROI centred on (cx, cy) for a given odd sample size, clamped to doc. */
export function sampleRoi(
  cx: number,
  cy: number,
  size: SampleSize,
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  const half = Math.floor(size / 2);
  let x = Math.floor(cx) - half;
  let y = Math.floor(cy) - half;
  let w: number = size;
  let h: number = size;
  if (x < 0) {
    w += x;
    x = 0;
  }
  if (y < 0) {
    h += y;
    y = 0;
  }
  if (x + w > docW) w = Math.max(1, docW - x);
  if (y + h > docH) h = Math.max(1, docH - y);
  if (w < 1) w = 1;
  if (h < 1) h = 1;
  return { x, y, width: w, height: h };
}
