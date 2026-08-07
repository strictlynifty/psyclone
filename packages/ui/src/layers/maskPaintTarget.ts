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
  return getPaintTarget() === 'mask'
    ? 'Paint target: Layer Mask (brush reveals/hides)'
    : 'Paint target: Pixels';
}

export function ensureMaskPaintTarget(): void {
  setPaintTarget('mask');
}

export function ensurePixelPaintTarget(): void {
  setPaintTarget('pixels');
}

export { getPaintTarget, setPaintTarget, togglePaintTarget };
