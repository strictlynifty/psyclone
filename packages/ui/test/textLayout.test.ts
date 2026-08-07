import { describe, expect, it } from 'vitest';

import {
  estimateTypeBox,
  layoutStubPositions,
  measureStubWidth,
  stubAdvances,
} from '../src/tools/type/textLayout.js';

describe('textLayout stub P3-15', () => {
  it('stub advances match half-em', () => {
    const r = stubAdvances('Hi', 20);
    expect(r.advances).toEqual([10, 10]);
  });

  it('layout wraps when maxWidth tight', () => {
    const r = stubAdvances('ABCD', 20); // 10 each
    const pos = layoutStubPositions(r, 0, 0, 25);
    expect(pos.length).toBe(4);
    expect(pos[2]!.y).toBeGreaterThan(pos[0]!.y);
  });

  it('estimateTypeBox for point type', () => {
    const b = estimateTypeBox('Hi', 24);
    expect(b.width).toBeGreaterThan(0);
    expect(b.height).toBeGreaterThan(0);
  });

  it('measureStubWidth scales with size', () => {
    expect(measureStubWidth('aa', 20)).toBe(20);
  });
});
