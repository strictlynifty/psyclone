/**
 * Magnetic lasso edge snap — pure TS mirror of `select/advanced.rs` (**P3-21**).
 * Uses luminance gradient magnitude; no React, no pixels retained after tool ends.
 */

export type PointI = { readonly x: number; readonly y: number };

function lum(rgba: Uint8Array | Uint8ClampedArray, w: number, x: number, y: number): number {
  const o = (y * w + x) * 4;
  if (o + 2 >= rgba.length) return 0;
  return 0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!;
}

function edgeStrength(
  rgba: Uint8Array | Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
): number {
  if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) return 0;
  const gx = lum(rgba, w, x + 1, y) - lum(rgba, w, x - 1, y);
  const gy = lum(rgba, w, x, y + 1) - lum(rgba, w, x, y - 1);
  return Math.hypot(gx, gy);
}

/**
 * From `from` toward `toward`, snap to strongest edge within `search` px.
 */
export function magneticLassoSnap(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  from: PointI,
  toward: PointI,
  search: number,
): PointI {
  if (width < 2 || height < 2 || search < 1) return toward;
  const dx = toward.x - from.x;
  const dy = toward.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const step = Math.min(dist, 12);
  const cx = Math.round(from.x + (dx / dist) * step);
  const cy = Math.round(from.y + (dy / dist) * step);
  const r = Math.floor(search);
  let best: PointI = {
    x: Math.max(0, Math.min(width - 1, cx)),
    y: Math.max(0, Math.min(height - 1, cy)),
  };
  let bestScore = -1;
  for (let oy = -r; oy <= r; oy++) {
    for (let ox = -r; ox <= r; ox++) {
      const x = cx + ox;
      const y = cy + oy;
      if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) continue;
      const e = edgeStrength(rgba, width, height, x, y);
      const along = (ox * dx + oy * dy) / dist;
      const score = e + along * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}
