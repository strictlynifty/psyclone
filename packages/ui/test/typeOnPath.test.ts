import { describe, expect, it } from 'vitest';

import { planTypeOnPath } from '../src/tools/type/typeOnPath.js';

describe('type on path P3-18', () => {
  it('samples along a horizontal line', () => {
    const p = planTypeOnPath([0, 0, 100, 0], 3);
    expect(p.ok).toBe(true);
    expect(p.samples).toHaveLength(3);
    expect(p.samples[0]!.x).toBeCloseTo(0, 5);
    expect(p.samples[1]!.x).toBeCloseTo(50, 5);
    expect(p.samples[2]!.x).toBeCloseTo(100, 5);
    expect(p.samples[0]!.angleDeg).toBeCloseTo(0, 5);
  });

  it('rejects empty path', () => {
    expect(planTypeOnPath([], 2).ok).toBe(false);
    expect(planTypeOnPath([0, 0], 2).ok).toBe(false);
  });
});
