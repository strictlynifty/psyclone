/**
 * P6-10 32-bit preview exposure helpers.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  applyF32PreviewRgba8,
  exposureMultiplier,
  getF32Preview,
  setF32PreviewEnabled,
  setF32PreviewExposure,
} from '../src/color/f32Preview.js';

describe('f32Preview', () => {
  beforeEach(() => {
    setF32PreviewExposure(0);
    setF32PreviewEnabled(true);
  });

  it('exposure multiplier is 2^stops', () => {
    expect(exposureMultiplier(0)).toBe(1);
    expect(exposureMultiplier(1)).toBe(2);
    expect(exposureMultiplier(-1)).toBe(0.5);
  });

  it('apply brightens mid-grey with +1 stop', () => {
    const buf = new Uint8Array([128, 128, 128, 255]);
    applyF32PreviewRgba8(buf, 1);
    expect(buf[0]!).toBeGreaterThan(200);
    expect(buf[3]).toBe(255);
  });

  it('clamps exposure range', () => {
    setF32PreviewExposure(99);
    expect(getF32Preview().exposure).toBe(5);
    setF32PreviewExposure(-99);
    expect(getF32Preview().exposure).toBe(-5);
  });
});
