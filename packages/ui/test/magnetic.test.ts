import { describe, expect, it } from 'vitest';

import { magneticLassoSnap } from '../src/select/magnetic.js';

describe('magneticLassoSnap (P3-21)', () => {
  it('snaps toward a vertical edge', () => {
    const w = 8;
    const h = 8;
    const rgba = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const v = x >= 4 ? 255 : 0;
        rgba[o] = v;
        rgba[o + 1] = v;
        rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    }
    const p = magneticLassoSnap(w, h, rgba, { x: 1, y: 4 }, { x: 6, y: 4 }, 3);
    expect(p.x).toBeGreaterThanOrEqual(3);
    expect(p.x).toBeLessThanOrEqual(5);
  });
});
