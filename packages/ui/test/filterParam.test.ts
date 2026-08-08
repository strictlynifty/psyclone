import { describe, expect, it } from 'vitest';

import { clampFilterParam } from '../src/dialogs/FilterParamDialog.js';

describe('clampFilterParam', () => {
  it('clamps and handles NaN', () => {
    expect(clampFilterParam(0.5, 0.1, 100, 2)).toBe(0.5);
    expect(clampFilterParam(999, 0.1, 100, 2)).toBe(100);
    expect(clampFilterParam(Number.NaN, 0.1, 100, 2)).toBe(2);
  });
});
