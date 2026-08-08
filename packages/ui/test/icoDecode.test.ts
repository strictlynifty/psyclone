/**
 * P6-11 host ICO decode (BITMAP path).
 */
import { describe, expect, it } from 'vitest';

import { decodeIcoRgba8, sniffIco } from '../src/file/icoDecode.js';

/** Build a minimal 1×1 32-bpp ICO matching core encode layout. */
function encodeTinyIco(r: number, g: number, b: number, a: number): Uint8Array {
  const xorSize = 4;
  const andRow = 4; // padded
  const andSize = andRow;
  const dibSize = 40 + xorSize + andSize;
  const offset = 22;
  const out = new Uint8Array(offset + dibSize);
  out[2] = 1;
  out[4] = 1;
  out[6] = 1;
  out[7] = 1;
  out[10] = 1;
  out[12] = 32;
  out[14] = dibSize & 0xff;
  out[15] = (dibSize >> 8) & 0xff;
  out[18] = offset & 0xff;
  // BITMAPINFOHEADER
  let o = offset;
  out[o] = 40;
  o += 4;
  out[o] = 1; // width
  o += 4;
  out[o] = 2; // height * 2
  o += 4;
  out[o] = 1; // planes
  o += 2;
  out[o] = 32;
  o += 2;
  o += 24;
  // BGRA pixel
  out[o] = b;
  out[o + 1] = g;
  out[o + 2] = r;
  out[o + 3] = a;
  return out;
}

describe('icoDecode', () => {
  it('sniff and decode 1×1', () => {
    const bytes = encodeTinyIco(255, 0, 0, 255);
    expect(sniffIco(bytes)).toBe(true);
    const d = decodeIcoRgba8(bytes);
    expect(d).not.toBeNull();
    expect(d!.width).toBe(1);
    expect(d!.height).toBe(1);
    expect(d!.rgba[0]).toBe(255);
    expect(d!.rgba[1]).toBe(0);
  });

  it('rejects non-ico', () => {
    expect(decodeIcoRgba8(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });

  it('sync path skips pure PNG-in-ICO (async handles those)', () => {
    // ICONDIR + one entry pointing at a PNG signature payload (not BITMAP).
    const pngSig = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const out = new Uint8Array(22 + pngSig.length);
    out[2] = 1;
    out[4] = 1;
    out[6] = 16;
    out[7] = 16;
    out[14] = pngSig.length & 0xff;
    out[18] = 22;
    out.set(pngSig, 22);
    expect(sniffIco(out)).toBe(true);
    expect(decodeIcoRgba8(out)).toBeNull();
  });
});
