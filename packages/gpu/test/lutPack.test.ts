/**
 * GPU LUT pack — parity with core pack_lut_texture (P2-09 / P3-19).
 */
import { describe, expect, it } from 'vitest';

import {
  packIdentityLutRgba8,
  packInvertLutRgba8,
  packPosterizeLutRgba8,
} from '../src/lutPack.js';

describe('lutPack', () => {
  it('invert is 1024 bytes and complements', () => {
    const p = packInvertLutRgba8();
    expect(p).toHaveLength(1024);
    expect(p[0]).toBe(255);
    expect(p[255 * 4]).toBe(0);
    expect(p[100 * 4]).toBe(155);
    expect(p[3]).toBe(255);
  });

  it('identity is passthrough', () => {
    const p = packIdentityLutRgba8();
    expect(p[128 * 4]).toBe(128);
    expect(p[128 * 4 + 3]).toBe(255);
  });

  it('posterize 2 levels is binary', () => {
    const p = packPosterizeLutRgba8(2);
    expect(p[0]).toBe(0);
    expect(p[255 * 4]).toBe(255);
    expect(p[64 * 4]).toBe(0);
    expect(p[200 * 4]).toBe(255);
  });
});
