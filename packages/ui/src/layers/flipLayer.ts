/**
 * Flip a layer's exported RGBA buffer in place (content AABB).
 * Used by Edit ▸ Transform ▸ Flip Layer Horizontal/Vertical.
 */

export function flipRgbaBuffer(
  width: number,
  height: number,
  rgba: Uint8Array | Uint8ClampedArray,
  horizontal: boolean,
  vertical: boolean,
): Uint8ClampedArray {
  const w = Math.max(0, Math.floor(width));
  const h = Math.max(0, Math.floor(height));
  const need = w * h * 4;
  const out = new Uint8ClampedArray(need);
  if (need === 0) return out;
  const src = rgba;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = horizontal ? w - 1 - x : x;
      const sy = vertical ? h - 1 - y : y;
      const si = (sy * w + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = src[si] ?? 0;
      out[di + 1] = src[si + 1] ?? 0;
      out[di + 2] = src[si + 2] ?? 0;
      out[di + 3] = src[si + 3] ?? 0;
    }
  }
  return out;
}

/**
 * Document-space origin after flipping a rect about the document centre
 * (Image ▸ Flip style when applied to a single layer's placement).
 */
export function flipPlacementOrigin(
  left: number,
  top: number,
  width: number,
  height: number,
  docW: number,
  docH: number,
  horizontal: boolean,
  vertical: boolean,
): { left: number; top: number } {
  let nl = left;
  let nt = top;
  if (horizontal) nl = docW - (left + width);
  if (vertical) nt = docH - (top + height);
  return { left: nl, top: nt };
}
