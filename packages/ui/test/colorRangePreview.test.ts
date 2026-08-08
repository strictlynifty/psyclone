import { describe, expect, it } from 'vitest';

import { renderColourRangePreview } from '../src/color/colorRangePreview.js';

describe('renderColourRangePreview', () => {
  it('selects exact FG red at low fuzz', () => {
    // 2×1: red + blue
    const rgba = new Uint8Array([200, 10, 10, 255, 10, 10, 200, 255]);
    const out = new Uint8ClampedArray(8);
    renderColourRangePreview(rgba, 2, 1, out, {
      samples: [[200, 10, 10]],
      fuzziness: 20,
      invert: false,
    });
    expect(out[0]!).toBeGreaterThan(200);
    expect(out[4]!).toBeLessThan(40);
  });

  it('invert complements', () => {
    const rgba = new Uint8Array([200, 10, 10, 255]);
    const out = new Uint8ClampedArray(4);
    renderColourRangePreview(rgba, 1, 1, out, {
      samples: [[200, 10, 10]],
      fuzziness: 40,
      invert: true,
    });
    expect(out[0]!).toBeLessThan(20);
  });

  it('reds preset prefers red', () => {
    const rgba = new Uint8Array([220, 20, 20, 255, 20, 200, 200, 255]);
    const out = new Uint8ClampedArray(8);
    renderColourRangePreview(rgba, 2, 1, out, {
      samples: [[0, 0, 0]],
      fuzziness: 40,
      invert: false,
      preset: 'reds',
    });
    expect(out[0]!).toBeGreaterThan(out[4]!);
  });
});
