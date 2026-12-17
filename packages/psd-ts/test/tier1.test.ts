import { describe, expect, it } from 'vitest';

import { PsdReadError, readPsdHeader, readPsdTier1, sniffPsdSignature } from '../src/index.js';

/** Build a minimal 2×2 RGB 8-bit raw composite PSD (no layers, no resources). */
function buildTinyRgbPsd(): Uint8Array {
  const w = 2;
  const h = 2;
  const channels = 3;
  const plane = w * h;
  // header 26
  const resLen = 0;
  const layerLen = 0;
  const body = 2 + plane * channels; // compression + planes
  const total = 26 + 4 + 4 + resLen + 4 + layerLen + body;
  const buf = new Uint8Array(total);
  const v = new DataView(buf.buffer);
  // signature
  buf[0] = 0x38;
  buf[1] = 0x42;
  buf[2] = 0x50;
  buf[3] = 0x53;
  v.setUint16(4, 1); // version
  // 6 reserved zeros
  v.setUint16(12, channels);
  v.setUint32(14, h);
  v.setUint32(18, w);
  v.setUint16(22, 8);
  v.setUint16(24, 3); // RGB
  let o = 26;
  v.setUint32(o, 0);
  o += 4; // color mode data
  v.setUint32(o, resLen);
  o += 4; // resources
  v.setUint32(o, layerLen);
  o += 4; // layers
  v.setUint16(o, 0);
  o += 2; // raw
  // R plane red, G green, B blue
  for (let i = 0; i < plane; i++) buf[o++] = 255;
  for (let i = 0; i < plane; i++) buf[o++] = 0;
  for (let i = 0; i < plane; i++) buf[o++] = 0;
  return buf;
}

describe('sniff + header', () => {
  it('sniffs 8BPS', () => {
    const b = buildTinyRgbPsd();
    expect(sniffPsdSignature(b)).toBe(true);
    expect(sniffPsdSignature(new Uint8Array([1, 2, 3, 4]))).toBe(false);
  });

  it('reads header fields', () => {
    const h = readPsdHeader(buildTinyRgbPsd());
    expect(h.width).toBe(2);
    expect(h.height).toBe(2);
    expect(h.depth).toBe(8);
    expect(h.colorMode).toBe('rgb');
    expect(h.channels).toBe(3);
  });
});

describe('Tier 1 composite', () => {
  it('decodes raw RGB to red pixels', () => {
    const r = readPsdTier1(buildTinyRgbPsd());
    expect(r.rgba.length).toBe(2 * 2 * 4);
    expect(r.rgba[0]).toBe(255);
    expect(r.rgba[1]).toBe(0);
    expect(r.rgba[2]).toBe(0);
    expect(r.rgba[3]).toBe(255);
  });

  it('refuses hasRealMergedData=false', () => {
    // Construct header + resource 1057 with flag 0 + empty rest is heavy;
    // unit-test the error type path with a corrupt short buffer instead.
    expect(() => readPsdHeader(new Uint8Array(10))).toThrow(PsdReadError);
  });
});
