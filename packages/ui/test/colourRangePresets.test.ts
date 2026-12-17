import { describe, expect, it } from 'vitest';

import {
  COLOUR_RANGE_PRESETS,
  hexToRgbTriple,
  packExtraRgb,
} from '../src/color/colourRangePresets.js';

describe('colourRangePresets', () => {
  it('has ten §3.8 presets', () => {
    expect(COLOUR_RANGE_PRESETS).toHaveLength(10);
    expect(COLOUR_RANGE_PRESETS.map((p) => p.key)).toContain('reds');
    expect(COLOUR_RANGE_PRESETS.map((p) => p.key)).toContain('skin');
  });

  it('packs extra RGB triples', () => {
    expect(
      packExtraRgb([
        [1, 2, 3],
        [4, 5, 6],
      ]),
    ).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('parses hex', () => {
    expect(hexToRgbTriple('#ff0080')).toEqual([255, 0, 128]);
    expect(hexToRgbTriple('00ff00')).toEqual([0, 255, 0]);
  });
});
