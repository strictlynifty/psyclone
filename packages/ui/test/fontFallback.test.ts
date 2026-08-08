import { describe, expect, it } from 'vitest';

import {
  fallbackStatusLine,
  itemizeScripts,
  scriptOfCodepoint,
} from '../src/tools/type/fontFallback.js';

describe('fontFallback P3-16 client itemize', () => {
  it('classifies major scripts', () => {
    expect(scriptOfCodepoint('A'.codePointAt(0)!)).toBe('latin');
    expect(scriptOfCodepoint('中'.codePointAt(0)!)).toBe('cjk');
    expect(scriptOfCodepoint('한'.codePointAt(0)!)).toBe('hangul');
    expect(scriptOfCodepoint(0x1f600)).toBe('emoji');
    expect(scriptOfCodepoint('א'.codePointAt(0)!)).toBe('hebrew');
  });

  it('itemizes latin+cjk+emoji into multiple runs', () => {
    const runs = itemizeScripts('A中😀');
    expect(runs.length).toBeGreaterThanOrEqual(3);
    expect(runs.map((r) => r.script)).toEqual(
      expect.arrayContaining(['latin', 'cjk', 'emoji']),
    );
  });

  it('preserves original family in status line', () => {
    const s = fallbackStatusLine('Hi中', 'MyFont');
    expect(s.originalFamily).toBe('MyFont');
    expect(s.multiScript).toBe(true);
    expect(s.runCount).toBeGreaterThanOrEqual(2);
  });
});
