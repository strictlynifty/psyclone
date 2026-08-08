import { describe, expect, it } from 'vitest';

import {
  applyStyleToRange,
  coerceRunsForText,
  mergeAdjacentRuns,
  runsCoverText,
  singleStyleRun,
} from '../src/tools/type/typeStyleRuns.js';

describe('typeStyleRuns P3-15 multi-style', () => {
  it('single run covers text', () => {
    const r = singleStyleRun('Hello', 'sans', 12);
    expect(runsCoverText('Hello', r)).toBe(true);
  });

  it('applyStyleToRange splits mid-word', () => {
    const base = singleStyleRun('ABCDEF', 'A', 12);
    const next = applyStyleToRange('ABCDEF', base, 2, 4, {
      family: 'B',
      sizePx: 24,
    });
    expect(runsCoverText('ABCDEF', next)).toBe(true);
    expect(next.length).toBe(3);
    expect(next[0]).toMatchObject({ start: 0, len: 2, family: 'A' });
    expect(next[1]).toMatchObject({ start: 2, len: 2, family: 'B', sizePx: 24 });
    expect(next[2]).toMatchObject({ start: 4, len: 2, family: 'A' });
  });

  it('mergeAdjacentRuns collapses identical', () => {
    const m = mergeAdjacentRuns([
      { start: 0, len: 2, family: 'x', sizePx: 10 },
      { start: 2, len: 3, family: 'x', sizePx: 10 },
    ]);
    expect(m).toHaveLength(1);
    expect(m[0]!.len).toBe(5);
  });

  it('coerceRunsForText resets when length mismatch', () => {
    const bad = [{ start: 0, len: 2, family: 'x', sizePx: 10 }];
    const c = coerceRunsForText('longer', bad, 'f', 14);
    expect(c).toEqual([{ start: 0, len: 6, family: 'f', sizePx: 14 }]);
  });
});
