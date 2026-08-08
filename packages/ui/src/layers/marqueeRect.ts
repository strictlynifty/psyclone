/**
 * Rectangular / elliptical marquee drag geometry — pure helpers.
 * Photoshop modifiers: Shift = 1:1 constraint; Alt = draw from centre.
 */

export interface MarqueeDragOpts {
  readonly constrain?: boolean;
  readonly fromCenter?: boolean;
}

/**
 * Build a document-space axis-aligned rect from drag start → current point.
 * Coordinates may be fractional; caller floors/ceils for integer selection.
 */
export function marqueeRectFromDrag(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  opts: MarqueeDragOpts = {},
): { x: number; y: number; width: number; height: number } {
  let dx = x1 - x0;
  let dy = y1 - y0;

  if (opts.constrain) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = Math.sign(dx || 1) * side;
    dy = Math.sign(dy || 1) * side;
  }

  if (opts.fromCenter) {
    const hw = Math.abs(dx);
    const hh = Math.abs(dy);
    return {
      x: x0 - hw,
      y: y0 - hh,
      width: hw * 2,
      height: hh * 2,
    };
  }

  return {
    x: Math.min(x0, x0 + dx),
    y: Math.min(y0, y0 + dy),
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}

/** Clamp a rect into [0, docW) × [0, docH) with min 1×1 when non-empty. */
export function clampMarqueeToDoc(
  r: { x: number; y: number; width: number; height: number },
  docW: number,
  docH: number,
): { x: number; y: number; width: number; height: number } {
  let x = Math.floor(r.x);
  let y = Math.floor(r.y);
  let w = Math.max(1, Math.ceil(r.width));
  let h = Math.max(1, Math.ceil(r.height));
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
  if (x >= docW) x = Math.max(0, docW - 1);
  if (y >= docH) y = Math.max(0, docH - 1);
  return { x, y, width: w, height: h };
}
