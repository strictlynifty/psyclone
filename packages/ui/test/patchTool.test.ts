import { describe, expect, it } from 'vitest';

import {
  patchOffsetFromDrag,
  patchStatusLabel,
} from '../src/viewport/patchTool.js';

describe('patchTool P3-22', () => {
  it('off = dragEnd − selection origin', () => {
    expect(patchOffsetFromDrag({ x: 40, y: 20 }, { x: 10, y: 5 })).toEqual({
      offX: -30,
      offY: -15,
    });
  });

  it('rounds fractional document coords', () => {
    expect(
      patchOffsetFromDrag({ x: 10.4, y: 10.6 }, { x: 0.2, y: 0.9 }),
    ).toEqual({ offX: -10, offY: -10 });
  });

  it('status label names heal, mode, and sample-all', () => {
    expect(patchStatusLabel(-24, 0, true, true, false)).toBe(
      'Heal Patch · src · offset -24,0 · sample all',
    );
    expect(patchStatusLabel(8, 4, false, false, true)).toBe(
      'Patch · dest · offset 8,4',
    );
  });
});
