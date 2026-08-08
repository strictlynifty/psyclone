import { describe, expect, it } from 'vitest';

import {
  encodeGifRgba8,
  gifSubBlocks,
  lzwEncodeGif,
  quantizeRgbaToGifPalette,
} from '../src/export/gifEncode.js';

describe('gifEncode P3-30', () => {
  it('quantize empty → empty indices', () => {
    const q = quantizeRgbaToGifPalette(0, 0, new Uint8Array(0));
    expect(q.indices.length).toBe(0);
  });

  it('quantize opaque pixel maps to non-transparent', () => {
    const rgba = new Uint8Array([255, 0, 0, 255]);
    const q = quantizeRgbaToGifPalette(1, 1, rgba);
    expect(q.indices).toHaveLength(1);
    expect(q.indices[0]).not.toBe(0);
  });

  it('transparent pixel maps to index 0', () => {
    const rgba = new Uint8Array([10, 20, 30, 0]);
    const q = quantizeRgbaToGifPalette(1, 1, rgba);
    expect(q.indices[0]).toBe(0);
  });

  it('lzw + subblocks non-empty', () => {
    const idx = new Uint8Array([1, 1, 2, 2, 1]);
    const lzw = lzwEncodeGif(idx, 2);
    expect(lzw.length).toBeGreaterThan(0);
    const blocks = gifSubBlocks(lzw);
    expect(blocks[blocks.length - 1]).toBe(0);
  });

  it('encodeGifRgba8 writes GIF89a header and trailer', () => {
    // 2×2 checker: red + transparent
    const rgba = new Uint8Array([
      255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 255,
    ]);
    const gif = encodeGifRgba8(2, 2, rgba);
    expect(gif.length).toBeGreaterThan(20);
    expect(String.fromCharCode(gif[0]!, gif[1]!, gif[2]!, gif[3]!, gif[4]!, gif[5]!)).toBe(
      'GIF89a',
    );
    expect(gif[gif.length - 1]).toBe(0x3b);
  });

  it('adversarial empty dims → empty', () => {
    expect(encodeGifRgba8(0, 10, new Uint8Array(0)).length).toBe(0);
  });
});
