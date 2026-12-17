import { describe, expect, it } from 'vitest';

import { pointsToLut } from '../src/widgets/CurveEditor.js';

describe('pointsToLut P2-10', () => {
  it('identity line', () => {
    const lut = pointsToLut([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
    expect(lut[0]).toBe(0);
    expect(lut[255]).toBe(255);
    expect(lut[128]).toBeGreaterThan(120);
    expect(lut[128]).toBeLessThan(136);
  });
});
