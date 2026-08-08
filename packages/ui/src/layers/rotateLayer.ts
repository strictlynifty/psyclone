/**
 * Layer rotate geometry — Edit ▸ Transform ▸ Rotate 90° CW/CCW.
 * Destination AABB keeps the content centre fixed.
 */

export interface LayerBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * @param quarters positive = CW 90° steps; negative = CCW.
 * Returns destination rect for `TransformPaintLayer` with rotation_deg matching.
 */
export function rotateBoundsAboutCenter(
  b: LayerBounds,
  quarters: number,
): { bounds: LayerBounds; rotationDeg: number } {
  const q = ((quarters % 4) + 4) % 4;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const swap = q === 1 || q === 3;
  const nw = swap ? b.height : b.width;
  const nh = swap ? b.width : b.height;
  return {
    bounds: {
      x: Math.round(cx - nw / 2),
      y: Math.round(cy - nh / 2),
      width: Math.max(1, Math.round(nw)),
      height: Math.max(1, Math.round(nh)),
    },
    rotationDeg: q * 90,
  };
}

/** Arrow-key nudge step (Photoshop: 1 px, Shift = 10). */
export function nudgeStep(shiftKey: boolean): number {
  return shiftKey ? 10 : 1;
}

export function nudgeDelta(
  key: string,
  shiftKey: boolean,
): { dx: number; dy: number } | null {
  const s = nudgeStep(shiftKey);
  switch (key) {
    case 'ArrowLeft':
      return { dx: -s, dy: 0 };
    case 'ArrowRight':
      return { dx: s, dy: 0 };
    case 'ArrowUp':
      return { dx: 0, dy: -s };
    case 'ArrowDown':
      return { dx: 0, dy: s };
    default:
      return null;
  }
}
