import { describe, expect, it } from 'vitest';

import {
  blendsLinear,
  bytesPerPixelRgba,
  quantizeU16Channel,
  renderTargetFormatForDepth,
  rgba16ToRgba8,
  rgba8ToRgba16,
} from '../src/color/bitDepth.js';

describe('bitDepth P5-09', () => {
  it('A6 formats', () => {
    expect(renderTargetFormatForDepth(8)).toBe('rgba16float');
    expect(renderTargetFormatForDepth(16)).toBe('rgba32float');
    expect(renderTargetFormatForDepth(32)).toBe('rgba32float');
    expect(blendsLinear(16)).toBe(false);
    expect(blendsLinear(32)).toBe(true);
  });

  it('bpp', () => {
    expect(bytesPerPixelRgba(8)).toBe(4);
    expect(bytesPerPixelRgba(16)).toBe(8);
    expect(bytesPerPixelRgba(32)).toBe(16);
  });

  it('8↔16 roundtrip', () => {
    const src = new Uint8Array([0, 128, 255, 200]);
    const mid = rgba8ToRgba16(src);
    const back = rgba16ToRgba8(mid);
    expect(back[0]).toBe(0);
    expect(back[2]).toBe(255);
    expect(Math.abs(back[1]! - 128)).toBeLessThanOrEqual(1);
    expect(quantizeU16Channel(0)).toBe(0);
    expect(quantizeU16Channel(65535)).toBe(255);
  });
});
