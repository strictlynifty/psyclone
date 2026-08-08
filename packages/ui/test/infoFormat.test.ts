import { describe, expect, it } from 'vitest';

import {
  formatHex,
  formatPointer,
  formatRgbLine,
  formatSelectionBounds,
} from '../src/panels/info/infoFormat.js';

describe('infoFormat', () => {
  it('formats rgb and hex', () => {
    expect(formatRgbLine(255, 128, 0)).toBe('255, 128, 0');
    expect(formatRgbLine(1, 2, 3, 200)).toBe('1, 2, 3 · α200');
    expect(formatHex(255, 0, 16)).toBe('#ff0010');
  });

  it('formats selection and pointer', () => {
    expect(formatSelectionBounds(null)).toBe('None');
    expect(
      formatSelectionBounds({ x: 1, y: 2, width: 10, height: 20 }),
    ).toBe('1, 2 · 10×20');
    expect(formatPointer(null)).toBe('—, —');
    expect(formatPointer({ x: 5, y: 9 })).toBe('5, 9');
  });
});
