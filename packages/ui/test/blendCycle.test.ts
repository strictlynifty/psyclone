import { describe, expect, it } from 'vitest';

import {
  nextBlendMode,
  normalizeBlendKey,
  parseOpacityPercent,
} from '../src/layers/blendCycle.js';
import {
  actualPixelsView,
  fitDocumentView,
  zoomInView,
  zoomToSelectionView,
} from '../src/view/viewCommands.js';

describe('blendCycle P3', () => {
  it('normalizes and cycles blend modes', () => {
    expect(normalizeBlendKey('mul')).toBe('mul ');
    const n = nextBlendMode('norm');
    expect(n).not.toBe('norm');
    expect(normalizeBlendKey(n).length).toBe(4);
    expect(nextBlendMode(n, true)).toBe(normalizeBlendKey('norm'));
  });

  it('parses opacity percent', () => {
    expect(parseOpacityPercent('75')).toBe(75);
    expect(parseOpacityPercent(150)).toBe(100);
    expect(parseOpacityPercent(-1)).toBe(0);
    expect(parseOpacityPercent('x')).toBeNull();
  });
});

describe('viewCommands P3', () => {
  it('zoom in increases zoom', () => {
    const v = zoomInView({ zoom: 1, panX: 0, panY: 0, rotationDeg: 0 }, 100, 100);
    expect(v.zoom).toBeGreaterThan(1);
  });

  it('actual pixels snaps to 1', () => {
    const v = actualPixelsView(
      { zoom: 0.5, panX: 10, panY: 10, rotationDeg: 0 },
      0,
      0,
    );
    expect(v.zoom).toBeCloseTo(1, 5);
  });

  it('fit and zoom to selection', () => {
    const fit = fitDocumentView(2000, 1000, 800, 600);
    expect(fit.zoom).toBeLessThan(1);
    const z = zoomToSelectionView(
      fit,
      { x: 100, y: 100, width: 200, height: 100 },
      800,
      600,
    );
    expect(z.zoom).toBeGreaterThan(fit.zoom);
  });
});
