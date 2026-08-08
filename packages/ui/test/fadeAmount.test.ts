import { describe, expect, it } from 'vitest';

import { parseFadeAmount } from '../src/tools/type/fadeAmount.js';

describe('parseFadeAmount', () => {
  it('clamps to 0..100', () => {
    expect(parseFadeAmount(-5)).toBe(0);
    expect(parseFadeAmount(150)).toBe(100);
    expect(parseFadeAmount(40)).toBe(40);
  });

  it('parses strings', () => {
    expect(parseFadeAmount(' 33.5 ')).toBe(33.5);
  });

  it('rejects garbage', () => {
    expect(parseFadeAmount('nope')).toBeNull();
    expect(parseFadeAmount(null)).toBeNull();
    expect(parseFadeAmount('')).toBeNull();
  });
});
