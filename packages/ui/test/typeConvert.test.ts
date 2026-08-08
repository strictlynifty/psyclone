import { describe, expect, it } from 'vitest';

import {
  applyAntiAliasRgba,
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

  it('applyAntiAliasRgba methods differ on semi-transparent edges', () => {
    const w = 4;
    const h = 4;
    const make = (): Uint8ClampedArray => {
      const p = new Uint8ClampedArray(w * h * 4);
      // Center soft edge
      for (let i = 0; i < w * h; i++) {
        p[i * 4 + 3] = 128;
      }
      p[0 * 4 + 3] = 255;
      p[(w * h - 1) * 4 + 3] = 0;
      return p;
    };
    const sharp = make();
    const smooth = make();
    const strong = make();
    applyAntiAliasRgba(sharp, w, h, 'sharp');
    applyAntiAliasRgba(smooth, w, h, 'smooth');
    applyAntiAliasRgba(strong, w, h, 'strong');
    // Sharp thresholds mid alpha; smooth blurs — not identical.
    let sharpMid = 0;
    let smoothMid = 0;
    for (let i = 0; i < w * h; i++) {
      sharpMid += sharp[i * 4 + 3] ?? 0;
      smoothMid += smooth[i * 4 + 3] ?? 0;
    }
    expect(sharpMid).not.toBe(smoothMid);
    // Strong amplifies vs smooth average
    let strongMid = 0;
    for (let i = 0; i < w * h; i++) strongMid += strong[i * 4 + 3] ?? 0;
    expect(strongMid).toBeGreaterThanOrEqual(smoothMid);
  });
});
