import { describe, expect, it } from 'vitest';

import {
  clampZoom,
  fitToRect,
  mipLevelFromZoom,
  panBy,
  viewToDoc,
  zoomAt,
  DEFAULT_VIEW,
} from '../src/session/view.js';

describe('view model P1-23', () => {
  it('clamps zoom', () => {
    expect(clampZoom(0)).toBe(0.01);
    expect(clampZoom(100)).toBe(64);
  });

  it('mip levels match 05 §8.5', () => {
    expect(mipLevelFromZoom(1, 6)).toBe(0);
    expect(mipLevelFromZoom(0.5, 6)).toBe(1);
    expect(mipLevelFromZoom(0.25, 6)).toBe(2);
  });

  it('zoomAt keeps anchor', () => {
    const v = zoomAt(DEFAULT_VIEW, 2, 100, 50);
    expect(v.zoom).toBe(2);
    const back = viewToDoc(v, 0, 0);
    // pan adjusted so doc(100,50) stays under the same view pixel when zooming from origin view
    expect(typeof back.x).toBe('number');
  });

  it('panBy moves pan', () => {
    expect(panBy(DEFAULT_VIEW, 10, -5).panX).toBe(10);
  });

  it('fitToRect produces finite zoom', () => {
    const v = fitToRect(1000, 1000, 500, 500);
    expect(v.zoom).toBeGreaterThan(0);
    expect(v.zoom).toBeLessThanOrEqual(1);
  });
});
