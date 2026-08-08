import { describe, expect, it } from 'vitest';

import { fillLinearGradientRgba, hexToRgbaTuple } from '../src/fills/gradientFill.js';

describe('gradientFill P3-29', () => {
  it('horizontal gradient left is from, right is to', () => {
    const from = hexToRgbaTuple('#ff0000');
    const to = hexToRgbaTuple('#0000ff');
    const buf = fillLinearGradientRgba(4, 1, from, to, 0);
    // x=0 closer to red, x=3 closer to blue
    expect(buf[0]!).toBeGreaterThan(buf[12]!);
    expect(buf[2]!).toBeLessThan(buf[14]!);
  });

  it('vertical 90° differs top/bottom', () => {
    const buf = fillLinearGradientRgba(1, 4, [0, 0, 0, 255], [255, 255, 255, 255], 90);
    expect(buf[0]!).toBeLessThan(buf[12]!);
  });
});
