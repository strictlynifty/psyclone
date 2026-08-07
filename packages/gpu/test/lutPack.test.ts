/**
 * GPU LUT pack — parity with core pack_lut_texture (P2-09 / P3-19).
 */
import { describe, expect, it } from 'vitest';

import {
  packDisplayLutRgba8,
  packIdentityLutRgba8,
  packInvertLutRgba8,
  packPosterizeLutRgba8,
  packThresholdLutRgba8,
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

  it('threshold cuts at level', () => {
    const p = packThresholdLutRgba8(128);
    expect(p[127 * 4]).toBe(0);
    expect(p[128 * 4]).toBe(255);
  });

  it('packDisplayLutRgba8 routes kinds', () => {
    expect(packDisplayLutRgba8('none')).toBeNull();
    expect(packDisplayLutRgba8('invert')).toHaveLength(1024);
    expect(packDisplayLutRgba8('posterize', 4)).toHaveLength(1024);
    expect(packDisplayLutRgba8('threshold', 64)).toHaveLength(1024);
  });
});
