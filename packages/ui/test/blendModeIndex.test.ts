/**
 * 05 §2.1 blend mode index map.
 */
import { describe, expect, it } from 'vitest';

import {
  blendModeIndex,
  blendModeKeyFromIndex,
  knownBlendModeCount,
} from '../src/layers/blendModeIndex.js';

describe('blendModeIndex', () => {
  it('maps normative table anchors', () => {
    expect(blendModeIndex('norm')).toBe(0);
    expect(blendModeIndex('mul')).toBe(3); // pad to mul 
    expect(blendModeIndex('mul ')).toBe(3);
    expect(blendModeIndex('scrn')).toBe(8);
    expect(blendModeIndex('over')).toBe(12);
    expect(blendModeIndex('sLit')).toBe(13);
    expect(blendModeIndex('diff')).toBe(19);
    expect(blendModeIndex('lum ')).toBe(26);
  });

  it('pass-through and unknown fall back to normal', () => {
    expect(blendModeIndex('pass')).toBe(0);
    expect(blendModeIndex('????')).toBe(0);
  });

  it('has 27 known leaf modes', () => {
    expect(knownBlendModeCount()).toBe(27);
    expect(blendModeKeyFromIndex(3)).toBe('mul ');
  });
});
