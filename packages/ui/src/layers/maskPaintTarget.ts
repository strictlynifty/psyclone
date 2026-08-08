/**
 * Mask paint target session helpers — unit-testable.
 */
import {
  getPaintTarget,
  setPaintTarget,
  togglePaintTarget,
  type PaintTarget,
} from '../viewport/corePaint.js';

export type { PaintTarget };

export function paintTargetStatusLine(): string {
  const t = getPaintTarget();
  if (t === 'mask') return 'Paint target: Layer Mask (brush reveals/hides)';
  if (t === 'extraChannel') return 'Paint target: Alpha/Spot channel plane';
  return 'Paint target: Pixels';
}

export function ensureMaskPaintTarget(): void {
  setPaintTarget('mask');
}

export function ensurePixelPaintTarget(): void {
  setPaintTarget('pixels');
}

export { getPaintTarget, setPaintTarget, togglePaintTarget };
