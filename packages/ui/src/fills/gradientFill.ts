/**
 * Linear gradient fill buffer — **P3-29** New Gradient Fill (structure + tiles).
 * Pure; no React (Spine Rule 2).
 */

export type Rgba = readonly [number, number, number, number];

/** Horizontal FG→BG linear gradient covering width×height. */
export function fillLinearGradientRgba(
  width: number,
  height: number,
  from: Rgba,
  to: Rgba,
  /** Angle degrees: 0 = left→right, 90 = top→bottom. */
  angleDeg = 0,
): Uint8ClampedArray {
  const n = Math.max(1, width) * Math.max(1, height);
  const out = new Uint8ClampedArray(n * 4);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Project corners to find t range along angle.
  const corners = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ] as const;
  let tMin = Infinity;
  let tMax = -Infinity;
  for (const [cx, cy] of corners) {
    const t = cx * cos + cy * sin;
    tMin = Math.min(tMin, t);
    tMax = Math.max(tMax, t);
  }
  const span = Math.max(1e-6, tMax - tMin);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const t = ((x * cos + y * sin) - tMin) / span;
      const u = Math.max(0, Math.min(1, t));
      const i = (y * width + x) * 4;
      out[i] = Math.round(from[0] + (to[0] - from[0]) * u);
      out[i + 1] = Math.round(from[1] + (to[1] - from[1]) * u);
      out[i + 2] = Math.round(from[2] + (to[2] - from[2]) * u);
      out[i + 3] = Math.round(from[3] + (to[3] - from[3]) * u);
    }
  }
  return out;
}

export function hexToRgbaTuple(
  hex: string,
  a = 255,
): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 202, 227, a];
  const n = Number.parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
