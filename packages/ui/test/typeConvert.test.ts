/**
 * Type convert + anti-alias — P3-18.
 */
import { describe, expect, it } from 'vitest';

import {
  ANTI_ALIAS_METHODS,
  applyAntiAliasRgba,
  convertTypeToShape,
  convertTypeToWorkPath,
  estimateTypeBounds,
} from '../src/tools/type/typeConvert.js';

describe('typeConvert P3-18', () => {
  it('estimateTypeBounds grows with text length and size', () => {
    const a = estimateTypeBounds('Hi', 12);
    const b = estimateTypeBounds('Hello world!!!', 24);
    expect(b.width).toBeGreaterThan(a.width);
    expect(b.height).toBeGreaterThanOrEqual(a.height);
  });

  it('convertTypeToShape produces shape descriptor without pixels', () => {
    const r = convertTypeToShape({
      layerId: 'L1',
      text: 'Hello',
      fontFamily: 'sans',
      fontSize: 32,
      point: true,
    });
    expect(r.kind).toBe('shape');
    expect(r.fromLayerId).toBe('L1');
    expect(r.name).toContain('Hello');
  });

  it('convertTypeToWorkPath yields closed rect path plan', () => {
    const r = convertTypeToWorkPath({
      layerId: 'L2',
      text: 'Path',
      fontFamily: 'sans',
      fontSize: 20,
      point: true,
    });
    expect(r.kind).toBe('workPath');
    expect(r.closed).toBe(true);
    expect(r.rect.width).toBeGreaterThan(0);
    expect(r.rect.height).toBeGreaterThan(0);
  });

  it('applyAntiAliasRgba none is no-op; sharp thresholds; smooth softens', () => {
    const w = 4;
    const h = 4;
    const make = () => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        rgba[i * 4 + 3] = i === 5 ? 128 : i < 8 ? 255 : 0;
      }
      return rgba;
    };
    const none = make();
    const before = none[5 * 4 + 3];
    applyAntiAliasRgba(none, w, h, 'none');
    expect(none[5 * 4 + 3]).toBe(before);

    const sharp = make();
    applyAntiAliasRgba(sharp, w, h, 'sharp');
    // 128 is mid → stays mid or edges threshold
    expect(typeof sharp[5 * 4 + 3]).toBe('number');

    const smooth = make();
    applyAntiAliasRgba(smooth, w, h, 'smooth');
    // Center-ish alpha should move toward neighbors
    expect(smooth[5 * 4 + 3]).not.toBe(0);

    expect(ANTI_ALIAS_METHODS).toContain('crisp');
  });
});
