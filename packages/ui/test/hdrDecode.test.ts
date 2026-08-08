/**
 * Host Radiance HDR decode parity (P6-11).
 */
import { describe, expect, it } from 'vitest';

import { decodeHdrRgba8 } from '../src/file/hdrDecode.js';

describe('decodeHdrRgba8', () => {
  it('decodes minimal 2×1 raw RGBE', () => {
    const header = '#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 2\n';
    const enc = new TextEncoder().encode(header);
    const pixels = new Uint8Array([128, 128, 128, 128, 0, 0, 0, 0]);
    const bytes = new Uint8Array(enc.length + pixels.length);
    bytes.set(enc, 0);
    bytes.set(pixels, enc.length);
    const dec = decodeHdrRgba8(bytes);
    expect(dec.width).toBe(2);
    expect(dec.height).toBe(1);
    expect(dec.rgba.length).toBe(8);
    expect(dec.rgba[7]).toBe(255);
    expect([dec.rgba[4], dec.rgba[5], dec.rgba[6]]).toEqual([0, 0, 0]);
  });
});
