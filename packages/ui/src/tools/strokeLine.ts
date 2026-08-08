/**
 * Straight-line stroke sampling — Shift+click brush path (`02` §10).
 * Pure geometry; callers stamp dabs / queue samples.
 */

export interface LineSample {
  readonly x: number;
  readonly y: number;
}

/**
 * Evenly spaced points from A→B inclusive of both ends.
 * @param spacingPx dab spacing in document px (typically size * 0.25)
 */
export function sampleLine(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  spacingPx: number,
): LineSample[] {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return [{ x: x1, y: y1 }];
  const step = Math.max(0.5, spacingPx);
  const n = Math.max(1, Math.ceil(dist / step));
  const out: LineSample[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    out.push({ x: x0 + dx * t, y: y0 + dy * t });
  }
  // Ensure exact endpoint
  out[out.length - 1] = { x: x1, y: y1 };
  return out;
}

/** Spacing residual carry for continuous stroke (same idea as dab residual). */
export function sampleLineWithResidual(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  spacingPx: number,
  residualIn: number,
): { samples: LineSample[]; residual: number } {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist < 1e-6) return { samples: [], residual: residualIn };
  const step = Math.max(0.5, spacingPx);
  const samples: LineSample[] = [];
  let traveled = residualIn;
  const ux = dx / dist;
  const uy = dy / dist;
  while (traveled + step <= dist + 1e-6) {
    traveled += step;
    const t = Math.min(1, traveled / dist);
    samples.push({ x: x0 + dx * t, y: y0 + dy * t });
  }
  // Always include endpoint for Shift-click completeness
  if (
    samples.length === 0 ||
    Math.hypot(samples[samples.length - 1]!.x - x1, samples[samples.length - 1]!.y - y1) > 0.25
  ) {
    samples.push({ x: x1, y: y1 });
  }
  const residual = traveled + step > dist ? traveled - dist + step : 0;
  // residual after line: how far past last interior step
  const lastInterior = Math.floor(dist / step) * step;
  const res = dist - lastInterior;
  void residual;
  void ux;
  void uy;
  return { samples, residual: res };
}
