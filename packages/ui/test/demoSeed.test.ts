/**
 * Demo seed helpers — sky must not cover the full canvas.
 */
import { describe, expect, it } from 'vitest';

import { skyGradientRgba, solidRgba } from '../src/viewport/corePaint.js';

describe('demo seed fills', () => {
  it('solid paper is fully opaque', () => {
    const p = solidRgba(4, 4, 0xf0, 0xee, 0xe8, 255);
    expect(p.length).toBe(64);
    expect(p[3]).toBe(255);
    expect(p[0]).toBe(0xf0);
  });

  it('sky is transparent in the lower half', () => {
    const w = 8;
    const h = 100;
    const sky = skyGradientRgba(w, h);
    // Bottom row fully transparent
    const bottom = ((h - 1) * w + 0) * 4 + 3;
    expect(sky[bottom]).toBe(0);
    // Near top has some alpha
    const top = (2 * w + 0) * 4 + 3;
    expect(sky[top]!).toBeGreaterThan(0);
    expect(sky[top]!).toBeLessThanOrEqual(120);
  });
});
