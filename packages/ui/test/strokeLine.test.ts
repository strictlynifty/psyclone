import { describe, expect, it } from 'vitest';

import { sampleLine } from '../src/tools/strokeLine.js';

describe('sampleLine', () => {
  it('includes both endpoints', () => {
    const s = sampleLine(0, 0, 10, 0, 5);
    expect(s[0]).toEqual({ x: 0, y: 0 });
    expect(s[s.length - 1]).toEqual({ x: 10, y: 0 });
  });

  it('spaces approximately by step', () => {
    const s = sampleLine(0, 0, 100, 0, 10);
    expect(s.length).toBe(11);
    expect(s[1]!.x).toBeCloseTo(10, 5);
  });

  it('handles zero-length', () => {
    const s = sampleLine(3, 4, 3, 4, 2);
    expect(s).toEqual([{ x: 3, y: 4 }]);
  });
});
