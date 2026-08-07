import { describe, expect, it, beforeEach } from 'vitest';

import {
  assertSharedMaskCardinality,
  enabledSmartFilters,
  pushSmartFilter,
  reopenSmartFilterStack,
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

  it('12-filter stack shares one mask (cardinality exit #2)', () => {
    let s: ReturnType<typeof pushSmartFilter> = [];
    const types = [
      'gaussianBlur',
      'boxBlur',
      'motionBlur',
      'addNoise',
      'unsharpMask',
      'highPass',
      'median',
      'emboss',
      'findEdges',
      'mosaic',
      'posterize',
      'threshold',
    ];
    for (let i = 0; i < 12; i++) {
      s = pushSmartFilter(s, types[i]!, i + 1, `fx${i}`);
    }
    const mask = { present: true, invert: false, density: 80 };
    const chk = assertSharedMaskCardinality(s, mask);
    expect(chk.ok).toBe(true);
    const reopened = reopenSmartFilterStack(s, mask);
    expect(reopened.stack).toHaveLength(12);
    expect(reopened.mask.present).toBe(true);
    expect(reopened.mask.density).toBe(80);
    // Reopen preserves params
    expect(reopened.stack.map((e) => e.param)).toEqual(
      types.map((_, i) => i + 1),
    );
    // One mask — not 12
    expect(Array.isArray(reopened.mask)).toBe(false);
  });
});
