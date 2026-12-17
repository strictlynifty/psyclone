import { describe, expect, it } from 'vitest';

import { openBySignature, sniffFormat } from '../src/commands/file/open.js';

describe('open by signature P1-32', () => {
  it('sniffs png/jpeg/webp/gif/unknown', () => {
    expect(sniffFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe('png');
    expect(sniffFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    const webp = new Uint8Array(12);
    webp.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(sniffFormat(webp)).toBe('webp');
    expect(sniffFormat(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe('gif');
    expect(sniffFormat(new Uint8Array([1, 2, 3]))).toBe('unknown');
  });

  it('rejects unknown without throwing', () => {
    const r = openBySignature(new Uint8Array([0, 1, 2, 3]));
    expect(r.format).toBe('unknown');
    expect(r.error).toBeTruthy();
  });

  it('marks raster formats for browser decode', () => {
    const png = openBySignature(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]));
    expect(png.browserDecode).toBe(true);
    const jpg = openBySignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    expect(jpg.browserDecode).toBe(true);
  });
});
