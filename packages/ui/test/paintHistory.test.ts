import { describe, expect, it } from 'vitest';

import { paintHistorySizePatch } from '../src/history/paintHistory.js';

describe('paintHistorySizePatch (undo/redo policy)', () => {
  it('returns null when size unchanged — no document rewrite', () => {
    expect(
      paintHistorySizePatch({ width: 800, height: 600 }, { width: 800, height: 600 }),
    ).toBeNull();
  });

  it('returns null when info missing', () => {
    expect(paintHistorySizePatch({ width: 800, height: 600 }, null)).toBeNull();
  });

  it('returns new size only when canvas actually changed', () => {
    expect(paintHistorySizePatch({ width: 800, height: 600 }, { width: 400, height: 300 })).toEqual(
      { width: 400, height: 300 },
    );
  });

  it('rejects non-positive sizes', () => {
    expect(
      paintHistorySizePatch({ width: 800, height: 600 }, { width: 0, height: 100 }),
    ).toBeNull();
  });
});
