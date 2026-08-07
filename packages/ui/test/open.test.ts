import { describe, expect, it } from 'vitest';

import { openBySignature, sniffFormat } from '../src/commands/file/open.js';

describe('open by signature P1-32', () => {
  it('sniffs png/jpeg/unknown', () => {
    expect(sniffFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]))).toBe('png');
    expect(sniffFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffFormat(new Uint8Array([1, 2, 3]))).toBe('unknown');
  });

  it('rejects unknown without throwing', () => {
    const r = openBySignature(new Uint8Array([0, 1, 2, 3]));
    expect(r.format).toBe('unknown');
    expect(r.error).toBeTruthy();
  });
});