/**
 * Crop tool model — **P2-29**, `01` §1.
 */

export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CropOptions {
  /** When true, pixels outside crop are deleted (default PS behavior option). */
  deleteCroppedPixels: boolean;
  aspect: 'free' | 'original' | '1:1' | '4:5' | '16:9';
}

export const DEFAULT_CROP: CropOptions = {
  deleteCroppedPixels: true,
  aspect: 'free',
};

/** Constrain rect to document bounds. */
export function clampCrop(r: CropRect, docW: number, docH: number): CropRect {
  let { x, y, width, height } = r;
  if (width < 1) width = 1;
  if (height < 1) height = 1;
  if (x < 0) {
    width += x;
    x = 0;
  }
  if (y < 0) {
    height += y;
    y = 0;
  }
  if (x + width > docW) width = docW - x;
  if (y + height > docH) height = docH - y;
  return {
    x: Math.max(0, Math.floor(x)),
    y: Math.max(0, Math.floor(y)),
    width: Math.max(1, Math.floor(width)),
    height: Math.max(1, Math.floor(height)),
  };
}
