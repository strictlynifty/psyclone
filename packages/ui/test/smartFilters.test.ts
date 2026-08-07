import { describe, expect, it, beforeEach } from 'vitest';

import {
  enabledSmartFilters,
  pushSmartFilter,
  reorderSmartFilter,
  resetSmartFilterIdSeqForTests,
  setSmartFilterEnabled,
} from '../src/layers/smartFilters.js';

describe('smartFilters stack (P3-10)', () => {
  beforeEach(() => {
    resetSmartFilterIdSeqForTests();
  });

  it('pushes and toggles entries', () => {
    let s = pushSmartFilter([], 'gaussianBlur', 2, 'a');
    s = pushSmartFilter(s, 'addNoise', 0.1, 'b');
    expect(s).toHaveLength(2);
    s = setSmartFilterEnabled(s, 'b', false);
    expect(enabledSmartFilters(s).map((e) => e.id)).toEqual(['a']);
  });

  it('reorders bottom-first stack', () => {
    let s = pushSmartFilter([], 'a', 1, 'a');
    s = pushSmartFilter(s, 'b', 1, 'b');
    s = pushSmartFilter(s, 'c', 1, 'c');
    s = reorderSmartFilter(s, 0, 2);
    expect(s.map((e) => e.id)).toEqual(['b', 'c', 'a']);
  });

  it('supports a 12-filter stack reopen pattern', () => {
    let s: ReturnType<typeof pushSmartFilter> = [];
    for (let i = 0; i < 12; i++) {
      s = pushSmartFilter(s, 'gaussianBlur', i, `f${i}`);
    }
    expect(s).toHaveLength(12);
    s = reorderSmartFilter(s, 11, 0);
    expect(s[0]?.id).toBe('f11');
    expect(s[0]?.param).toBe(11);
  });
});
