/**
 * Host font enumeration — P3-16.
 */
import { describe, expect, it } from 'vitest';

import {
  SCRIPT_FALLBACK_FAMILIES,
  STANDARD_FONT_FAMILIES,
  canLoadHostFontData,
  cssStackForScript,
  listHostFontFamilies,
  typePreviewFontStack,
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

describe('script fallback stacks (P3-16 / exit #6 policy)', () => {
  it('covers major scripts with non-empty family lists', () => {
    for (const key of [
      'latin',
      'cyrillic',
      'greek',
      'hebrew',
      'arabic',
      'hangul',
      'thai',
      'cjk',
      'emoji',
    ] as const) {
      expect(SCRIPT_FALLBACK_FAMILIES[key].length).toBeGreaterThan(0);
      const stack = cssStackForScript(key);
      expect(stack).toContain('sans-serif');
    }
  });

  it('typePreviewFontStack prefers user family then multi-script fallbacks', () => {
    const stack = typePreviewFontStack('My Font');
    expect(stack.startsWith('"My Font"')).toBe(true);
    expect(stack).toMatch(/Segoe UI Emoji|Apple Color Emoji|Noto Color Emoji/);
    expect(stack).toContain('sans-serif');
  });
});
