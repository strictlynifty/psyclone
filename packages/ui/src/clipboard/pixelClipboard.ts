/**
 * Host-side pixel clipboard — Edit ▸ Copy / Copy Merged / Paste / Cut.
 *
 * Module singleton only (never Zustand / React — Spine Rule 2).
 * Holds a single straight RGBA8 crop in document space.
 */

export interface PixelClipboardEntry {
  readonly width: number;
  readonly height: number;
  /** Document-space origin of the crop when copied. */
  readonly originX: number;
  readonly originY: number;
  readonly rgba: Uint8ClampedArray;
  /** 'layer' | 'merged' for status / Paste semantics. */
  readonly kind: 'layer' | 'merged';
}

let entry: PixelClipboardEntry | null = null;

export function setPixelClipboard(next: PixelClipboardEntry | null): void {
  if (!next || next.width < 1 || next.height < 1) {
    entry = null;
    return;
  }
  const need = next.width * next.height * 4;
  if (next.rgba.length < need) {
    entry = null;
    return;
  }
  // Defensive copy so callers can reuse their buffer.
  entry = {
    width: next.width,
    height: next.height,
    originX: next.originX,
    originY: next.originY,
    kind: next.kind,
    rgba: new Uint8ClampedArray(next.rgba.subarray(0, need)),
  };
}

export function getPixelClipboard(): PixelClipboardEntry | null {
  return entry;
}

export function hasPixelClipboard(): boolean {
  return entry !== null && entry.width > 0 && entry.height > 0;
}

export function clearPixelClipboard(): void {
  entry = null;
}

export function pixelClipboardSummary(): string {
  if (!entry) return 'empty';
  return `${entry.kind} ${entry.width}×${entry.height} @ ${entry.originX},${entry.originY}`;
}

/**
 * Crop a document-space AABB out of a layer (or flatten) export.
 * Intersects with export bounds; returns null if empty.
 */
export function cropRgbaFromExport(
  exp: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
    readonly rgba: Uint8Array | Uint8ClampedArray;
  },
  sel: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  } | null,
  docW: number,
  docH: number,
): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
} | null {
  const sx0 = sel ? Math.max(0, Math.floor(sel.x)) : 0;
  const sy0 = sel ? Math.max(0, Math.floor(sel.y)) : 0;
  const sx1 = sel
    ? Math.min(docW, sx0 + Math.floor(sel.width))
    : docW;
  const sy1 = sel
    ? Math.min(docH, sy0 + Math.floor(sel.height))
    : docH;
  const lx0 = exp.left;
  const ly0 = exp.top;
  const lx1 = exp.left + exp.width;
  const ly1 = exp.top + exp.height;
  const ix0 = Math.max(sx0, lx0);
  const iy0 = Math.max(sy0, ly0);
  const ix1 = Math.min(sx1, lx1);
  const iy1 = Math.min(sy1, ly1);
  const w = ix1 - ix0;
  const h = iy1 - iy0;
  if (w < 1 || h < 1) return null;
  const crop = new Uint8ClampedArray(w * h * 4);
  const srcW = exp.width;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const lx = ix0 - lx0 + col;
      const ly = iy0 - ly0 + row;
      const si = (ly * srcW + lx) * 4;
      const di = (row * w + col) * 4;
      crop[di] = exp.rgba[si]!;
      crop[di + 1] = exp.rgba[si + 1]!;
      crop[di + 2] = exp.rgba[si + 2]!;
      crop[di + 3] = exp.rgba[si + 3]!;
    }
  }
  return { x: ix0, y: iy0, width: w, height: h, rgba: crop };
}

/**
 * Build a hollow rectangle stroke (inside the AABB) as straight RGBA.
 * Location: centre of the 1-px edge (Photoshop "Inside" for small widths).
 */
export function strokeSelectionRgba(
  width: number,
  height: number,
  strokeWidth: number,
  r: number,
  g: number,
  b: number,
  a = 255,
): Uint8ClampedArray {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const sw = Math.max(1, Math.min(Math.floor(strokeWidth), Math.floor(Math.min(w, h) / 2) || 1));
  const out = new Uint8ClampedArray(w * h * 4);
  const paint = (x0: number, y0: number, x1: number, y1: number): void => {
    const xa = Math.max(0, Math.min(w, Math.floor(x0)));
    const ya = Math.max(0, Math.min(h, Math.floor(y0)));
    const xb = Math.max(0, Math.min(w, Math.floor(x1)));
    const yb = Math.max(0, Math.min(h, Math.floor(y1)));
    for (let y = ya; y < yb; y++) {
      for (let x = xa; x < xb; x++) {
        const i = (y * w + x) * 4;
        out[i] = r & 255;
        out[i + 1] = g & 255;
        out[i + 2] = b & 255;
        out[i + 3] = a & 255;
      }
    }
  };
  // Top / bottom bands + left / right strips (corners painted once).
  paint(0, 0, w, sw);
  paint(0, h - sw, w, h);
  paint(0, sw, sw, h - sw);
  paint(w - sw, sw, w, h - sw);
  return out;
}
