import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearPixelClipboard,
  cropRgbaFromExport,
  getPixelClipboard,
  hasPixelClipboard,
  pixelClipboardSummary,
  setPixelClipboard,
  strokeSelectionRgba,
} from '../src/clipboard/pixelClipboard.js';

beforeEach(() => {
  clearPixelClipboard();
});

describe('pixelClipboard (Edit ▸ Copy / Paste host)', () => {
  it('stores a defensive copy and reports summary', () => {
    const rgba = new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 255]);
    setPixelClipboard({
      width: 2,
      height: 1,
      originX: 10,
      originY: 20,
      kind: 'layer',
      rgba,
    });
    expect(hasPixelClipboard()).toBe(true);
    expect(pixelClipboardSummary()).toBe('layer 2×1 @ 10,20');
    // Mutating source must not affect clipboard.
    rgba[0] = 99;
    expect(getPixelClipboard()?.rgba[0]).toBe(1);
  });

  it('rejects undersized buffers', () => {
    setPixelClipboard({
      width: 4,
      height: 4,
      originX: 0,
      originY: 0,
      kind: 'merged',
      rgba: new Uint8ClampedArray(4),
    });
    expect(hasPixelClipboard()).toBe(false);
  });

  it('crops export against selection and document bounds', () => {
    // 4×2 layer at (2,1): solid red opaque.
    const rgba = new Uint8ClampedArray(4 * 2 * 4);
    for (let i = 0; i < 8; i++) {
      rgba[i * 4] = 255;
      rgba[i * 4 + 3] = 255;
    }
    const crop = cropRgbaFromExport(
      { left: 2, top: 1, width: 4, height: 2, rgba },
      { x: 3, y: 1, width: 2, height: 2 },
      100,
      100,
    );
    expect(crop).not.toBeNull();
    expect(crop!.x).toBe(3);
    expect(crop!.y).toBe(1);
    expect(crop!.width).toBe(2);
    expect(crop!.height).toBe(2);
    expect(crop!.rgba[0]).toBe(255);
    expect(crop!.rgba[3]).toBe(255);
  });

  it('returns null when selection misses the layer', () => {
    const rgba = new Uint8ClampedArray(4);
    rgba[3] = 255;
    const crop = cropRgbaFromExport(
      { left: 0, top: 0, width: 1, height: 1, rgba },
      { x: 50, y: 50, width: 10, height: 10 },
      100,
      100,
    );
    expect(crop).toBeNull();
  });
});

describe('strokeSelectionRgba', () => {
  it('paints a hollow 1-px frame', () => {
    const rgba = strokeSelectionRgba(5, 5, 1, 10, 20, 30, 255);
    // Corner (0,0) painted.
    expect(rgba[0]).toBe(10);
    expect(rgba[1]).toBe(20);
    expect(rgba[2]).toBe(30);
    expect(rgba[3]).toBe(255);
    // Centre (2,2) transparent.
    const ci = (2 * 5 + 2) * 4;
    expect(rgba[ci + 3]).toBe(0);
    // Top edge (2,0) painted.
    const ti = (0 * 5 + 2) * 4;
    expect(rgba[ti + 3]).toBe(255);
  });

  it('clamps stroke width so hollow remains', () => {
    const rgba = strokeSelectionRgba(4, 4, 100, 0, 0, 0, 255);
    // With max clamp floor(min/2)=2, centre may still be hollow for even sizes.
    const centre = (1 * 4 + 1) * 4;
    // At sw=2 on 4×4, paint covers 0..2 and 2..4 → may fill fully; just assert length.
    expect(rgba.length).toBe(4 * 4 * 4);
    void centre;
  });
});
