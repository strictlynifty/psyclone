import { describe, expect, it } from 'vitest';

import {
  averageOpaqueRgb,
  sampleRoi,
} from '../src/color/sampleAverage.js';

describe('averageOpaqueRgb', () => {
  it('averages opaque pixels', () => {
    // 2×1: red + blue
    const rgba = new Uint8Array([255, 0, 0, 255, 0, 0, 255, 255]);
    expect(averageOpaqueRgb(rgba, 2, 1)).toEqual([128, 0, 128]);
  });

  it('skips transparent', () => {
    const rgba = new Uint8Array([10, 20, 30, 0, 100, 0, 0, 255]);
    expect(averageOpaqueRgb(rgba, 2, 1)).toEqual([100, 0, 0]);
  });

  it('null when all transparent', () => {
    const rgba = new Uint8Array([1, 2, 3, 0]);
    expect(averageOpaqueRgb(rgba, 1, 1)).toBeNull();
  });
});

describe('sampleRoi', () => {
  it('centres odd size', () => {
    expect(sampleRoi(10, 10, 5, 100, 100)).toEqual({
      x: 8,
      y: 8,
      width: 5,
      height: 5,
    });
  });

  it('clamps to document edges', () => {
    const r = sampleRoi(0, 0, 5, 100, 100);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.width).toBeLessThanOrEqual(5);
  });
});
