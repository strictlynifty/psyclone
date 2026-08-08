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

export interface DocRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Union of axis-aligned rects; null if empty list. */
export function unionDocRects(rects: readonly DocRect[]): DocRect | null {
  if (rects.length === 0) return null;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const r of rects) {
    if (r.width < 1 || r.height < 1) continue;
    x0 = Math.min(x0, r.x);
    y0 = Math.min(y0, r.y);
    x1 = Math.max(x1, r.x + r.width);
    y1 = Math.max(y1, r.y + r.height);
  }
  if (!Number.isFinite(x0) || x1 <= x0 || y1 <= y0) return null;
  return {
    x: Math.floor(x0),
    y: Math.floor(y0),
    width: Math.floor(x1 - x0),
    height: Math.floor(y1 - y0),
  };
}

/** Clamp a rect into the document, returning null if empty. */
export function clampDocRect(
  r: DocRect,
  docW: number,
  docH: number,
): DocRect | null {
  const x0 = Math.max(0, Math.floor(r.x));
  const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(docW, Math.floor(r.x + r.width));
  const y1 = Math.min(docH, Math.floor(r.y + r.height));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 1 || h < 1) return null;
  return { x: x0, y: y0, width: w, height: h };
}
