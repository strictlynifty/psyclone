import { describe, expect, it } from 'vitest';

import {
  guidesFromBounds,
  mergeGuides,
} from '../src/viewport/guidesFromBounds.js';

describe('guidesFromBounds', () => {
  it('returns four guides for a valid rect', () => {
    const g = guidesFromBounds({ x: 10, y: 20, width: 100, height: 50 });
    expect(g).toEqual([
      { orientation: 'v', position: 10 },
      { orientation: 'v', position: 110 },
      { orientation: 'h', position: 20 },
      { orientation: 'h', position: 70 },
    ]);
  });

  it('rejects empty/invalid', () => {
    expect(guidesFromBounds(null)).toEqual([]);
    expect(guidesFromBounds({ x: 0, y: 0, width: 0, height: 10 })).toEqual([]);
  });

  it('mergeGuides dedupes', () => {
    const a = guidesFromBounds({ x: 0, y: 0, width: 10, height: 10 });
    const m = mergeGuides(a, a);
    expect(m).toHaveLength(4);
    const m2 = mergeGuides(a, [{ orientation: 'v', position: 5 }]);
    expect(m2).toHaveLength(5);
  });
});
