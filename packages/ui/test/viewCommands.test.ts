import { describe, expect, it } from 'vitest';

import {
  actualPixelsView,
  fitDocumentView,
  fitLayersView,
  ZOOM_MARQUEE_MIN_CSS_PX,
  zoomInView,
  zoomMarqueeDocRect,
  zoomToSelectionView,
} from '../src/view/viewCommands.js';
import { DEFAULT_VIEW } from '@psyclone/ui-state';

describe('viewCommands', () => {
  it('zoomIn increases zoom', () => {
    const next = zoomInView(DEFAULT_VIEW, 100, 100);
    expect(next.zoom).toBeGreaterThan(DEFAULT_VIEW.zoom);
  });

  it('actualPixels snaps to 100%', () => {
    const v = { ...DEFAULT_VIEW, zoom: 0.5 };
    expect(actualPixelsView(v, 50, 50).zoom).toBeCloseTo(1, 5);
  });

  it('fitDocumentView fills viewport with pad', () => {
    const next = fitDocumentView(1000, 500, 800, 600);
    expect(next.zoom).toBeGreaterThan(0);
    expect(next.zoom).toBeLessThanOrEqual(1);
  });

  it('zoomToSelectionView and fitLayersView agree', () => {
    const bounds = { x: 10, y: 20, width: 100, height: 50 };
    const a = zoomToSelectionView(DEFAULT_VIEW, bounds, 400, 300);
    const b = fitLayersView(DEFAULT_VIEW, bounds, 400, 300);
    expect(b).toEqual(a);
    expect(a.zoom).toBeGreaterThan(DEFAULT_VIEW.zoom);
  });

  it('zoomMarqueeDocRect rejects tiny drags', () => {
    const map = (x: number, y: number) => ({ x, y });
    expect(zoomMarqueeDocRect(10, 10, 12, 12, map)).toBeNull();
    expect(
      zoomMarqueeDocRect(0, 0, ZOOM_MARQUEE_MIN_CSS_PX - 1, 0, map),
    ).toBeNull();
  });

  it('zoomMarqueeDocRect normalizes and maps CSS→doc', () => {
    // Identity map: CSS coords == doc for this unit test.
    const map = (x: number, y: number) => ({ x: x * 2, y: y * 2 });
    const r = zoomMarqueeDocRect(100, 50, 20, 80, map);
    expect(r).not.toBeNull();
    expect(r!.x).toBe(40); // min(100,20)*2
    expect(r!.y).toBe(100); // min(50,80)*2
    expect(r!.width).toBe(160); // |100-20|*2
    expect(r!.height).toBe(60); // |50-80|*2
  });
});
