import { describe, expect, it } from 'vitest';

import {
  flipPlacementOrigin,
  flipRgbaBuffer,
} from '../src/layers/flipLayer.js';

describe('flipRgbaBuffer', () => {
  it('flips 2×1 horizontally', () => {
    // left pixel red, right green
    const src = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255,
    ]);
    const out = flipRgbaBuffer(2, 1, src, true, false);
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(255);
    expect(out[4]).toBe(255);
    expect(out[5]).toBe(0);
  });

  it('flips 1×2 vertically', () => {
    const src = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 0, 255, 255,
    ]);
    const out = flipRgbaBuffer(1, 2, src, false, true);
    expect(out[2]).toBe(255); // top is former bottom blue
    expect(out[6]).toBe(0); // bottom is former top red's B
    expect(out[4]).toBe(255); // bottom R
  });
});

describe('flipPlacementOrigin', () => {
  it('mirrors about document axes', () => {
    expect(
      flipPlacementOrigin(10, 20, 30, 40, 100, 200, true, false),
    ).toEqual({ left: 60, top: 20 });
    expect(
      flipPlacementOrigin(10, 20, 30, 40, 100, 200, false, true),
    ).toEqual({ left: 10, top: 140 });
  });
});
