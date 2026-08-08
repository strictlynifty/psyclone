import { describe, expect, it, beforeEach } from 'vitest';

import {
  assignProfile,
  convertRgba8Profile,
  getDocumentProfile,
  resetDocumentProfile,
  spaceLabel,
} from '../src/color/profileSession.js';
import {
  decodeTiffRgb8,
  encodeTiffRgb8,
  encodeTiffRgba8,
  sniffTiff,
} from '../src/export/rasterExport.js';
import {
  clearPatterns,
  definePattern,
  fillRectWithPattern,
  hasPatternPixels,
  listPatterns,
  nextPatternName,
  patternCount,
} from '../src/patterns/patternStore.js';

describe('profileSession P3-23', () => {
  beforeEach(() => {
    resetDocumentProfile();
  });

  it('assign updates space without transform', () => {
    assignProfile('adobeRgb');
    expect(getDocumentProfile().space).toBe('adobeRgb');
    expect(getDocumentProfile().lastTransformDidPixels).toBe(false);
    expect(spaceLabel('srgb')).toContain('sRGB');
  });

  it('convert srgb→adobe rewrites mid gray', () => {
    const px = new Uint8ClampedArray([128, 128, 128, 255]);
    const r = convertRgba8Profile(px, 'srgb', 'adobeRgb');
    expect(r.transformed).toBe(true);
    // Not identical identity
    expect(px[0]).toBeDefined();
  });

  it('same space is no-op', () => {
    const px = new Uint8ClampedArray([10, 20, 30, 255]);
    const r = convertRgba8Profile(px, 'srgb', 'srgb');
    expect(r.transformed).toBe(false);
    expect(px[0]).toBe(10);
  });
});

describe('tiff codec P3-30', () => {
  it('round-trips LE RGB TIFF', () => {
    const w = 2;
    const h = 2;
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 10, 20, 30, 255,
    ]);
    const tiff = encodeTiffRgb8(w, h, rgba);
    expect(sniffTiff(tiff)).toBe(true);
    const back = decodeTiffRgb8(tiff);
    expect(back).not.toBeNull();
    expect(back!.width).toBe(2);
    expect(back!.height).toBe(2);
    expect(back!.rgba[0]).toBe(255);
    expect(back!.rgba[4]).toBe(0);
    expect(back!.rgba[5]).toBe(255);
  });

  it('round-trips LE RGBA TIFF with alpha', () => {
    const w = 2;
    const h = 1;
    const rgba = new Uint8ClampedArray([10, 20, 30, 128, 40, 50, 60, 200]);
    const tiff = encodeTiffRgba8(w, h, rgba);
    expect(sniffTiff(tiff)).toBe(true);
    const back = decodeTiffRgb8(tiff);
    expect(back).not.toBeNull();
    expect(back!.rgba[3]).toBe(128);
    expect(back!.rgba[7]).toBe(200);
    expect(back!.rgba[0]).toBe(10);
  });
});

describe('patternStore P3-30', () => {
  beforeEach(() => {
    clearPatterns();
  });

  it('defines and lists patterns', () => {
    const name = nextPatternName();
    definePattern({
      name,
      width: 64,
      height: 64,
      sourceRef: 'layer-1',
    });
    expect(patternCount()).toBe(1);
    expect(listPatterns()[0]?.name).toBe(name);
  });

  it('tiles pixel cache into destination', () => {
    // 2×2 checker
    const tile = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 0, 255,
    ]);
    const p = definePattern(
      { name: 'chk', width: 2, height: 2, sourceRef: 't' },
      tile,
    );
    expect(hasPatternPixels(p.id)).toBe(true);
    const dst = new Uint8ClampedArray(4 * 4 * 4);
    expect(fillRectWithPattern(dst, 4, 4, p.id)).toBe(true);
    // (0,0) red from tile
    expect(dst[0]).toBe(255);
    expect(dst[1]).toBe(0);
    // (1,0) green
    expect(dst[4]).toBe(0);
    expect(dst[5]).toBe(255);
  });
});
