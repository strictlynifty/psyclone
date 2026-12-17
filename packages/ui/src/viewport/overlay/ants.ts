/**
 * Marching ants overlay — **P2-16**, `02` §7.
 *
 * Device-pixel dashes; degradation to static outline above segment budget.
 */

export interface AntSegment {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export const ANTS_SEGMENT_BUDGET = 50_000;

export type AntsMode = 'animated' | 'static' | 'none';

export function antsMode(segmentCount: number): AntsMode {
  if (segmentCount <= 0) return 'none';
  if (segmentCount > ANTS_SEGMENT_BUDGET) return 'static';
  return 'animated';
}

/**
 * Draw ants on an overlay canvas. Coordinates are **view CSS pixels**.
 * Call from rAF; never from React render.
 */
export function drawAnts(
  ctx: CanvasRenderingContext2D,
  segments: readonly AntSegment[],
  phasePx: number,
  dpr: number,
): void {
  const mode = antsMode(segments.length);
  if (mode === 'none') return;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 1;
  ctx.setLineDash(mode === 'animated' ? [4, 4] : []);
  ctx.lineDashOffset = mode === 'animated' ? -phasePx : 0;
  // Black then white for contrast (guide accent available via --guide if needed)
  for (const stroke of ['#000', '#fff'] as const) {
    ctx.strokeStyle = stroke;
    if (stroke === '#fff') ctx.lineDashOffset = mode === 'animated' ? -phasePx - 4 : 0;
    ctx.beginPath();
    for (const s of segments) {
      ctx.moveTo(s.x0, s.y0);
      ctx.lineTo(s.x1, s.y1);
    }
    ctx.stroke();
  }
  ctx.restore();
}
