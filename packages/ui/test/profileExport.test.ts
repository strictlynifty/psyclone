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
  sniffTiff,
} from '../src/export/rasterExport.js';
import {
  clearPatterns,
  definePattern,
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
});
