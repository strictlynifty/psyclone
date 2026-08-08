import { describe, expect, it } from 'vitest';

import {
  countOpaquePixels,
  convertTypeToShape,
  convertTypeToWorkPath,
  estimateTypeBounds,
  opaqueBounds,
  rasterizeTypeAlpha,
} from '../src/tools/type/typeConvert.js';

describe('typeConvert P3-18 contour helpers', () => {
  it('estimateTypeBounds scales with text and size', () => {
    const a = estimateTypeBounds('Hi', 20, { x: 10, y: 20 });
    const b = estimateTypeBounds('HelloWorld', 20, { x: 10, y: 20 });
    expect(a.x).toBe(10);
    expect(a.y).toBe(20);
    expect(b.width).toBeGreaterThan(a.width);
  });

  it('convert plans mark contour pathHint', () => {
    const shape = convertTypeToShape({
      layerId: 'L1',
      text: 'Psyclone',
      fontFamily: 'Segoe UI',
      fontSize: 24,
      point: true,
    });
    expect(shape.pathHint).toBe('text-outline-contour');
    expect(shape.kind).toBe('shape');
    const wp = convertTypeToWorkPath({
      layerId: 'L1',
      text: 'Psyclone',
      fontFamily: 'Segoe UI',
      fontSize: 24,
      point: true,
    });
    expect(wp.contour).toBe(true);
    expect(wp.closed).toBe(true);
  });

  it('opaqueBounds and countOpaquePixels on synthetic buffer', () => {
    const w = 8;
    const h = 8;
    const pixels = new Uint8ClampedArray(w * h * 4);
    // 2×2 block at (2,3)
    for (const [x, y] of [
      [2, 3],
      [3, 3],
      [2, 4],
      [3, 4],
    ] as const) {
      const o = (y * w + x) * 4;
      pixels[o + 3] = 255;
    }
    expect(countOpaquePixels(pixels)).toBe(4);
    expect(opaqueBounds(pixels, w, h)).toEqual({
      x: 2,
      y: 3,
      width: 2,
      height: 2,
    });
  });

  it('rasterizeTypeAlpha produces ink when canvas available', () => {
    const baked = rasterizeTypeAlpha('Ag', 'sans-serif', 32);
    if (!baked) {
      // jsdom without canvas — skip soft assert
      expect(baked).toBeNull();
      return;
    }
    expect(baked.width).toBeGreaterThan(8);
    expect(baked.height).toBeGreaterThan(8);
    expect(countOpaquePixels(baked.pixels)).toBeGreaterThan(0);
    const b = opaqueBounds(baked.pixels, baked.width, baked.height);
    expect(b).not.toBeNull();
  });
});
