import { describe, expect, it } from 'vitest';

import {
  sampleAtDab,
  sourceOriginForStroke,
  strokeDelta,
} from '../src/viewport/alignedStamp.js';

describe('alignedStamp P3-22/P3-clone', () => {
  it('strokeDelta is dest − sample', () => {
    expect(strokeDelta({ x: 100, y: 50 }, { x: 10, y: 20 })).toEqual({
      x: 90,
      y: 30,
    });
  });

  it('non-aligned always samples from anchor', () => {
    const sample = { x: 10, y: 20 };
    const first = sourceOriginForStroke({ x: 100, y: 50 }, sample, false, null);
    expect(first.sourceOrigin).toEqual(sample);
    expect(first.nextLocked).toBeNull();
    const second = sourceOriginForStroke(
      { x: 200, y: 80 },
      sample,
      false,
      first.nextLocked,
    );
    expect(second.sourceOrigin).toEqual(sample);
  });

  it('aligned locks Δ after first stroke', () => {
    const sample = { x: 10, y: 20 };
    const first = sourceOriginForStroke({ x: 100, y: 50 }, sample, true, null);
    expect(first.sourceOrigin).toEqual(sample);
    expect(first.nextLocked).toEqual({ x: 90, y: 30 });
    // Second stroke start at (200,80): sourceOrigin = dest − Δ
    const second = sourceOriginForStroke(
      { x: 200, y: 80 },
      sample,
      true,
      first.nextLocked,
    );
    expect(second.sourceOrigin).toEqual({ x: 110, y: 50 });
    // Dab at dest continues: sampleAt = source0 + (dest − dest0)
    const s = sampleAtDab(
      { x: 210, y: 90 },
      { x: 200, y: 80 },
      second.sourceOrigin,
    );
    // = (110,50) + (10,10) = (120,60) = sample + (dest − firstDest)
    // firstDest was (100,50); sample+(210-100, 90-50) = (10,20)+(110,40)=(120,60)
    expect(s).toEqual({ x: 120, y: 60 });
  });
});
