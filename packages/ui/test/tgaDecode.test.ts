/**
 * P6-11 host TGA decode.
 */
import { describe, expect, it } from 'vitest';

import { decodeTgaRgba8, sniffTga } from '../src/file/tgaDecode.js';

describe('tgaDecode', () => {
  it('decodes minimal 32bpp uncompressed', () => {
    // 1×1 BGRA top-left: red
    const hdr = new Uint8Array(18);
    hdr[2] = 2;
    hdr[12] = 1;
    hdr[14] = 1;
    hdr[16] = 32;
    hdr[17] = 0x28;
    const pixel = new Uint8Array([0, 0, 255, 255]); // B G R A
    const bytes = new Uint8Array(18 + 4);
    bytes.set(hdr);
    bytes.set(pixel, 18);
    expect(sniffTga(bytes)).toBe(true);
    const d = decodeTgaRgba8(bytes);
    expect(d).not.toBeNull();
    expect(d!.width).toBe(1);
    expect(d!.rgba[0]).toBe(255);
    expect(d!.rgba[1]).toBe(0);
    expect(d!.rgba[2]).toBe(0);
  });

  it('rejects non-tga', () => {
    expect(decodeTgaRgba8(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
