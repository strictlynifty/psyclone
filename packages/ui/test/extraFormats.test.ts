import { describe, expect, it } from 'vitest';

import {
  encodeBmpRgba8,
  encodeHdrRgba8,
  encodeIcoRgba8,
  encodeTgaRgba8,
} from '../src/export/extraFormats.js';

describe('extraFormats P6-11', () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 1, 2, 3, 255]);

  it('encodes BMP with BM signature', () => {
    const enc = encodeBmpRgba8(2, 2, rgba);
    expect(enc[0]).toBe(0x42);
    expect(enc[1]).toBe(0x4d);
    expect(enc.length).toBeGreaterThan(54);
  });

  it('encodes TGA type-2 32bpp', () => {
    const enc = encodeTgaRgba8(2, 2, rgba);
    expect(enc[2]).toBe(2);
    expect(enc[16]).toBe(32);
    expect(enc.length).toBe(18 + 16);
  });

  it('encodes ICO', () => {
    const enc = encodeIcoRgba8(2, 2, rgba);
    expect(enc[2]).toBe(1);
    expect(enc[4]).toBe(1);
    expect(enc.length).toBeGreaterThan(22);
  });

  it('encodes Radiance HDR header', () => {
    const enc = encodeHdrRgba8(2, 2, rgba);
    const head = new TextDecoder().decode(enc.subarray(0, 80));
    expect(head.startsWith('#?RADIANCE')).toBe(true);
    expect(head).toContain('-Y 2 +X 2');
  });

  it('rejects oversized ICO', () => {
    expect(() => encodeIcoRgba8(300, 300, new Uint8Array(300 * 300 * 4))).toThrow();
  });
});
