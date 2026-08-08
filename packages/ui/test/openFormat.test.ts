/**
 * File open signature sniff — includes HDR/BMP (P6-11).
 */
import { describe, expect, it } from 'vitest';

import { openBySignature, sniffFormat } from '../src/commands/file/open.js';

describe('openBySignature hdr/bmp', () => {
  it('sniffs radiance hdr', () => {
    const bytes = new TextEncoder().encode('#?RADIANCE\n');
    expect(sniffFormat(bytes)).toBe('hdr');
    const r = openBySignature(bytes);
    expect(r.format).toBe('hdr');
    expect(r.coreDecode).toBe(true);
  });

  it('sniffs bmp', () => {
    const bytes = new Uint8Array([0x42, 0x4d, 0, 0]);
    expect(sniffFormat(bytes)).toBe('bmp');
  });

  it('sniffs svg', () => {
    const bytes = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(sniffFormat(bytes)).toBe('svg');
    const r = openBySignature(bytes);
    expect(r.svgImport).toBe(true);
  });
});
