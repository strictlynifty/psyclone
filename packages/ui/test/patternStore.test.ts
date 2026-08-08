import { describe, expect, it } from 'vitest';

import {
  definePattern,
  getLastPatternId,
  getPatternPixels,
  hasPatternPixels,
  listPatterns,
  resolveFillPatternId,
  setLastPatternId,
} from '../src/patterns/patternStore.js';

describe('patternStore', () => {
  it('define with pixels and resolve last', () => {
    setLastPatternId(null);
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    rgba.fill(200);
    const p = definePattern(
      {
        name: 'TestTile',
        width: 4,
        height: 4,
        sourceRef: 'test',
      },
      rgba,
    );
    expect(hasPatternPixels(p.id)).toBe(true);
    expect(getPatternPixels(p.id)?.length).toBe(64);
    expect(listPatterns().some((x) => x.id === p.id)).toBe(true);
    setLastPatternId(p.id);
    expect(getLastPatternId()).toBe(p.id);
    expect(resolveFillPatternId()).toBe(p.id);
  });

  it('structure-only has no pixels', () => {
    const p = definePattern({
      name: 'Empty',
      width: 8,
      height: 8,
      sourceRef: 'x',
    });
    expect(hasPatternPixels(p.id)).toBe(false);
  });
});
