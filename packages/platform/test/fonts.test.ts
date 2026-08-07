/**
 * Host font enumeration — P3-16.
 */
import { describe, expect, it } from 'vitest';

import {
  STANDARD_FONT_FAMILIES,
  canLoadHostFontData,
  listHostFontFamilies,
} from '../src/fonts/enumerate.js';

describe('listHostFontFamilies', () => {
  it('returns at least the standard set when LFA is unavailable', async () => {
    const list = await listHostFontFamilies();
    expect(list.length).toBeGreaterThanOrEqual(STANDARD_FONT_FAMILIES.length);
    expect(list.some((f) => f.family === 'Arial' || f.family === 'system-ui')).toBe(
      true,
    );
  });

  it('reports LFA availability without throwing', () => {
    expect(typeof canLoadHostFontData()).toBe('boolean');
  });
});
