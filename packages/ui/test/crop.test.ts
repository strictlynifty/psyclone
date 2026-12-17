import { describe, expect, it } from 'vitest';

import { clampCrop } from '../src/tools/crop/index.js';

describe('crop P2-29', () => {
  it('clamps to document', () => {
    const r = clampCrop({ x: -10, y: -5, width: 1000, height: 1000 }, 100, 80);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.width).toBeLessThanOrEqual(100);
    expect(r.height).toBeLessThanOrEqual(80);
  });
});
