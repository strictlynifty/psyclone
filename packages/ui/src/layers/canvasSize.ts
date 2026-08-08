/**
 * Canvas Size geometry helpers — Image ▸ Canvas Size.
 *
 * Does not scale pixels (that is Image Size). Anchor places the existing
 * document content inside the new canvas.
 */

export type CanvasAnchor =
  | 'nw'
  | 'n'
  | 'ne'
  | 'w'
  | 'c'
  | 'e'
  | 'sw'
  | 's'
  | 'se';

/** Parse single-letter / compass / numeric keypad-style anchor (default centre). */
export function parseCanvasAnchor(raw: string | null | undefined): CanvasAnchor {
  const s = (raw ?? 'c').trim().toLowerCase();
  if (s === 'nw' || s === 'tl' || s === '7') return 'nw';
  if (s === 'n' || s === 't' || s === '8') return 'n';
  if (s === 'ne' || s === 'tr' || s === '9') return 'ne';
  if (s === 'w' || s === 'l' || s === '4') return 'w';
  if (s === 'c' || s === 'center' || s === 'centre' || s === '5' || s === '') return 'c';
  if (s === 'e' || s === 'r' || s === '6') return 'e';
  if (s === 'sw' || s === 'bl' || s === '1') return 'sw';
  if (s === 's' || s === 'b' || s === '2') return 's';
  if (s === 'se' || s === 'br' || s === '3') return 'se';
  return 'c';
}

/**
 * Content offset (dx, dy) so old content sits at the chosen anchor of new canvas.
 * Positive dx shifts content right (padding on left).
 */
export function canvasContentOffset(
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
  anchor: CanvasAnchor,
): { dx: number; dy: number } {
  const freex = newW - oldW;
  const freey = newH - oldH;
  let fx = 0.5;
  let fy = 0.5;
  if (anchor.includes('w') || anchor === 'w') fx = 0;
  else if (anchor.includes('e') || anchor === 'e') fx = 1;
  if (anchor.includes('n') || anchor === 'n') fy = 0;
  else if (anchor.includes('s') || anchor === 's') fy = 1;
  if (anchor === 'c') {
    fx = 0.5;
    fy = 0.5;
  }
  return {
    dx: Math.floor(freex * fx),
    dy: Math.floor(freey * fy),
  };
}

/**
 * Crop rect in old-document space when shrinking to newW×newH with anchor.
 * Returns null if not a pure shrink (caller should expand path).
 */
export function canvasShrinkCrop(
  oldW: number,
  oldH: number,
  newW: number,
  newH: number,
  anchor: CanvasAnchor,
): { x: number; y: number; width: number; height: number } | null {
  if (newW > oldW || newH > oldH) return null;
  if (newW < 1 || newH < 1) return null;
  const { dx, dy } = canvasContentOffset(oldW, oldH, newW, newH, anchor);
  // Content sits at (dx,dy) in new canvas ⇒ crop origin is (-dx,-dy) in old.
  const x = Math.max(0, -dx);
  const y = Math.max(0, -dy);
  return {
    x,
    y,
    width: newW,
    height: newH,
  };
}
