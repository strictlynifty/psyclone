import { describe, expect, it } from 'vitest';

import { ANTS_SEGMENT_BUDGET, antsMode } from '../src/viewport/overlay/ants.js';

describe('ants P2-16', () => {
  it('degrades above budget', () => {
    expect(antsMode(0)).toBe('none');
    expect(antsMode(10)).toBe('animated');
    expect(antsMode(ANTS_SEGMENT_BUDGET + 1)).toBe('static');
  });
});
