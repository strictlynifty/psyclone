/**
 * Free Transform — **P2-27**, `02` §9, `01` §4.3.
 */

export type TransformHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate'
  | 'center';

export interface TransformState {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rotationDeg: number;
  /** Keep aspect when true; Shift always constrains (P5). */
  readonly constrain: boolean;
}

export function defaultTransform(bounds: {
  x: number;
  y: number;
  width: number;
  height: number;
}): TransformState {
  return {
    ...bounds,
    rotationDeg: 0,
    constrain: false,
  };
}

/** Affine matrix [a,b,c,d,e,f] for CSS/canvas (column-major-ish 2d). */
export function transformMatrix(t: TransformState): readonly [number, number, number, number, number, number] {
  const rad = (t.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cx = t.x + t.width / 2;
  const cy = t.y + t.height / 2;
  // translate to origin, rotate, translate back + position
  return [cos, sin, -sin, cos, cx - cos * cx + sin * cy, cy - sin * cx - cos * cy];
}

export function handlePositions(t: TransformState): Record<TransformHandle, { x: number; y: number }> {
  const { x, y, width: w, height: h } = t;
  return {
    nw: { x, y },
    n: { x: x + w / 2, y },
    ne: { x: x + w, y },
    e: { x: x + w, y: y + h / 2 },
    se: { x: x + w, y: y + h },
    s: { x: x + w / 2, y: y + h },
    sw: { x, y: y + h },
    w: { x, y: y + h / 2 },
    rotate: { x: x + w / 2, y: y - 24 },
    center: { x: x + w / 2, y: y + h / 2 },
  };
}