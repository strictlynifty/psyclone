import { describe, expect, it } from 'vitest';

import {
  computeHistogram,
  normalizeBins,
} from '../src/panels/histogram/histogramBins.js';

describe('histogramBins', () => {
  it('counts opaque red channel and skips transparent', () => {
    // 3 pixels: red opaque, green transparent, blue opaque
    const rgba = new Uint8Array([
      200, 0, 0, 255, // red
      0, 100, 0, 0, // green transparent — skipped
      0, 0, 50, 255, // blue
    ]);
    const r = computeHistogram(rgba, 'r', true);
    expect(r.total).toBe(2);
    expect(r.bins[200]).toBe(1);
    expect(r.bins[0]).toBe(1); // blue's R
    expect(r.min).toBe(0);
    expect(r.max).toBe(200);
  });

  it('luma uses Rec.709 weights', () => {
    const rgba = new Uint8Array([255, 255, 255, 255]);
    const h = computeHistogram(rgba, 'luma', true);
    expect(h.total).toBe(1);
    expect(h.bins[255]).toBe(1);
    expect(h.mean).toBe(255);
    expect(h.median).toBe(255);
  });

  it('normalizeBins scales max to 1', () => {
    const bins = new Uint32Array(256);
    bins[10] = 50;
    bins[20] = 100;
    const n = normalizeBins(bins);
    expect(n[20]).toBeCloseTo(1);
    expect(n[10]).toBeCloseTo(0.5);
  });

  it('empty when all transparent', () => {
    const rgba = new Uint8Array([1, 2, 3, 0, 4, 5, 6, 0]);
    const h = computeHistogram(rgba, 'g', true);
    expect(h.total).toBe(0);
    expect(h.mean).toBe(0);
  });
});
