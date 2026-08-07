import { describe, expect, it } from 'vitest';

import { normalizeEnumValue } from '../src/descriptor/read.js';

describe('descriptor P2-31', () => {
  it('normalizes long-form enums', () => {
    expect(normalizeEnumValue('BlnM.colorBurn')).toBe('colorBurn');
    expect(normalizeEnumValue('ClrB')).toBe('ClrB');
  });
});