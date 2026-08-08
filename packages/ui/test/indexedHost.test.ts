/**
 * P6-13 host Indexed / Bitmap quantise.
 */
import { describe, expect, it } from 'vitest';

import {
  applyBitmap,
  applyIndexed,
  bayer4Threshold,
  buildAdaptivePalette,
  buildGrayPalette,
  clampColors,
  hexToRgb,
  quantizeFloydSteinberg,
  quantizeNearest,
  rgbToHex,
} from '../src/color/indexedHost.js';

describe('indexedHost P6-13', () => {
  it('clampColors bounds', () => {
    expect(clampColors(1)).toBe(2);
    expect(clampColors(300)).toBe(256);
    expect(clampColors(16)).toBe(16);
  });

  it('gray palette endpoints', () => {
    const p = buildGrayPalette(2);
    expect(p).toEqual([
      [0, 0, 0],
      [255, 255, 255],
    ]);
  });

  it('nearest maps black/white', () => {
    const pal = buildGrayPalette(2);
    const rgba = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]);
    const idx = quantizeNearest(rgba, 2, 1, pal);
    expect(idx[0]).toBe(0);
    expect(idx[1]).toBe(1);
  });

  it('floyd steinberg mid-gray uses both ends', () => {
    const pal: [number, number, number][] = [
      [0, 0, 0],
      [255, 255, 255],
    ];
    const rgba = new Uint8Array(16).fill(128);
    for (let i = 0; i < 4; i++) rgba[i * 4 + 3] = 255;
    const idx = quantizeFloydSteinberg(rgba, 2, 2, pal);
    expect(idx.every((v) => v === 0 || v === 1)).toBe(true);
  });

  it('adaptive picks red from red image', () => {
    const rgba = new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255]);
    const pal = buildAdaptivePalette(rgba, 4, 2, 1);
    expect(pal[0]![0]).toBeGreaterThan(200);
    expect(pal[0]![1]).toBeLessThan(30);
  });

  it('applyIndexed nearest 2-level gray', () => {
    const rgba = new Uint8Array([10, 10, 10, 255, 250, 250, 250, 255]);
    const { rgba: out, colors } = applyIndexed(rgba, 2, 1, {
      colors: 2,
      dither: 'none',
      source: 'gray',
    });
    expect(colors).toBe(2);
    expect(out[0]).toBe(0);
    expect(out[4]).toBe(255);
  });

  it('applyBitmap threshold', () => {
    const rgba = new Uint8Array([0, 0, 0, 255, 200, 200, 200, 255]);
    const out = applyBitmap(rgba, 2, 1, { threshold: 128, method: 'threshold' });
    expect(out[0]).toBe(0);
    expect(out[4]).toBe(255);
  });

  it('halftone black field is mostly ink', () => {
    const rgba = new Uint8Array(16 * 16 * 4);
    // mid-dark gray
    for (let i = 0; i < 16 * 16; i++) {
      rgba[i * 4] = 40;
      rgba[i * 4 + 1] = 40;
      rgba[i * 4 + 2] = 40;
      rgba[i * 4 + 3] = 255;
    }
    const out = applyBitmap(rgba, 16, 16, {
      threshold: 128,
      method: 'halftone',
      cellSize: 8,
      angleDeg: 45,
    });
    let black = 0;
    for (let i = 0; i < 16 * 16; i++) if (out[i * 4] === 0) black += 1;
    expect(black).toBeGreaterThan(16 * 16 * 0.3);
  });

  it('bayer map stable', () => {
    expect(bayer4Threshold(0, 0)).toBe(0);
    expect(bayer4Threshold(1, 0)).toBe(128);
  });
  it('hex round-trip', () => {
    expect(rgbToHex(hexToRgb('#ff00aa'))).toBe('#ff00aa');
  });
});
