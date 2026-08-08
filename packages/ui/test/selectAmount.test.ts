import { describe, expect, it } from 'vitest';

import { parseSelectAmount } from '../src/tools/type/selectAmount.js';

describe('parseSelectAmount P3-21', () => {
  it('clamps and parses', () => {
    expect(parseSelectAmount('3.5')).toBe(3.5);
    expect(parseSelectAmount(-1, { min: 0 })).toBe(0);
    expect(parseSelectAmount(999, { max: 100 })).toBe(100);
    expect(parseSelectAmount('2.7', { integer: true })).toBe(3);
  });

  it('rejects garbage', () => {
    expect(parseSelectAmount('nope')).toBeNull();
    expect(parseSelectAmount(null)).toBeNull();
  });
});
