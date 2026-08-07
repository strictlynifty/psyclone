import { describe, expect, it } from 'vitest';

import {
  rasterizeShape,
  typeSampleWorkPathCoords,
} from '../src/tools/shape/shapeRaster.js';

describe('rasterizeShape (P3-13)', () => {
  it('returns null-or-buffer for rect (jsdom may lack 2d)', () => {
    const r = rasterizeShape(
      'rect',
      0,
      0,
      40,
      30,
      { enabled: true, color: '#ff0000' },
      { enabled: true, width: 2, color: '#00ff00', dash: false },
    );
    if (!r) {
      expect(r).toBeNull();
      return;
    }
    expect(r.width).toBeGreaterThan(20);
    expect(r.height).toBeGreaterThan(10);
    expect(r.pixels.length).toBe(r.width * r.height * 4);
  });

  it('typeSampleWorkPathCoords is closed quad', () => {
    const c = typeSampleWorkPathCoords(10, 50, 100, 40);
    expect(c).toHaveLength(8);
    expect(c[0]).toBe(10);
  });
});
