import { describe, expect, it } from 'vitest';

import { glyphInkSuite, measureGlyphInk } from '../src/tools/type/glyphInk.js';

describe('glyphInk exit #6 partial', () => {
  it('measureGlyphInk returns structured result', () => {
    const r = measureGlyphInk('A', 'sans-serif', 32);
    // jsdom may lack 2d — either ok with ink or honest no-2d/no-ink
    expect(r.width).toBeGreaterThan(0);
    if (r.reason === 'no 2d' || r.reason === 'no document') {
      expect(r.ok).toBe(false);
    } else if (r.ok) {
      expect(r.opaquePixels).toBeGreaterThan(0);
    }
  });

  it('suite reports per-script ink including hangul/cyrillic', () => {
    const s = glyphInkSuite();
    expect(s.latin).toBeDefined();
    expect(s.cjk).toBeDefined();
    expect(s.emoji).toBeDefined();
    expect(s.hangul).toBeDefined();
    expect(s.cyrillic).toBeDefined();
    expect(typeof s.coreHaveInk).toBe('boolean');
    // Do not assert allHaveInk — host/jsdom dependent; document for operator
  });
});
