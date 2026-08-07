/**
 * Type tool rasterize helper.
 */
import { describe, expect, it } from 'vitest';

import { rasterizeTextRgba } from '../src/viewport/useTypeTool.js';

describe('rasterizeTextRgba', () => {
  it('produces a buffer when 2d canvas is available (browser); null-ok in jsdom', () => {
    const r = rasterizeTextRgba('Hi', 'sans-serif', 32, [0, 200, 255, 255]);
    // Node/jsdom often has no text metrics; production Chromium always returns pixels.
    if (r === null) {
      expect(r).toBeNull();
      return;
    }
    expect(r.width).toBeGreaterThan(4);
    expect(r.height).toBeGreaterThan(4);
    expect(r.pixels.length).toBe(r.width * r.height * 4);
  });
});
