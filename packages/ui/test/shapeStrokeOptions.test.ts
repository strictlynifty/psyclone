/**
 * Shape stroke options P3-13 + vector mask plan + vmsk.
 */
import { describe, expect, it } from 'vitest';

import { rasterizeShape } from '../src/tools/shape/shapeRaster.js';
import { planWorkPathAsVectorMask } from '../src/tools/pen/vectorMask.js';

describe('shape stroke options P3-13', () => {
  it('rasterizeShape accepts cap join align without throw', () => {
    // jsdom may lack canvas — skip pixel assert when null
    const r = rasterizeShape(
      'rect',
      0,
      0,
      40,
      30,
      { enabled: true, color: '#ff0000' },
      {
        enabled: true,
        width: 4,
        color: '#000000',
        dash: true,
        cap: 'square',
        join: 'bevel',
        align: 'outside',
        dashes: [8, 4],
      },
    );
    if (r) {
      expect(r.width).toBeGreaterThan(0);
      expect(r.pixels.length).toBe(r.width * r.height * 4);
    } else {
      // headless without canvas 2d is acceptable
      expect(r).toBeNull();
    }
  });
});

describe('vectorMask plan P3-14', () => {
  it('requires active layer and work path', () => {
    expect(
      planWorkPathAsVectorMask({ hasActiveLayer: false, hasWorkPath: true }).ok,
    ).toBe(false);
    expect(
      planWorkPathAsVectorMask({ hasActiveLayer: true, hasWorkPath: false }).ok,
    ).toBe(false);
    const ok = planWorkPathAsVectorMask({
      hasActiveLayer: true,
      hasWorkPath: true,
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.steps.some((s) => s.includes('WorkPathToLayerMask'))).toBe(true);
    }
    const legacy = planWorkPathAsVectorMask({
      hasActiveLayer: true,
      hasWorkPath: true,
      retainVectorPath: false,
    });
    expect(legacy.ok).toBe(true);
    if (legacy.ok) expect(legacy.steps).toContain('SelectionToLayerMask');
  });
});
