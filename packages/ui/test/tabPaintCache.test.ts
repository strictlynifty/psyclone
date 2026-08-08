import { describe, expect, it } from 'vitest';

import {
  clearTabPaintCache,
  dropTabPaint,
  hasTabPaint,
  storeTabPaint,
  tabPaintCacheSize,
  takeTabPaint,
} from '../src/viewport/tabPaintCache.js';

describe('tabPaintCache', () => {
  it('stores and retrieves psy bytes', () => {
    clearTabPaintCache();
    const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    storeTabPaint('tab-a', bytes);
    expect(hasTabPaint('tab-a')).toBe(true);
    expect(takeTabPaint('tab-a')).toEqual(bytes);
    // Mutation of original must not affect cache
    bytes[0] = 99;
    expect(takeTabPaint('tab-a')![0]).toBe(1);
    dropTabPaint('tab-a');
    expect(hasTabPaint('tab-a')).toBe(false);
    expect(tabPaintCacheSize()).toBe(0);
  });

  it('rejects tiny payloads', () => {
    clearTabPaintCache();
    storeTabPaint('x', new Uint8Array(4));
    expect(hasTabPaint('x')).toBe(false);
  });
});
