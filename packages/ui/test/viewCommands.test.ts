import { describe, expect, it } from 'vitest';

import {
  actualPixelsView,
  fitDocumentView,
  fitLayersView,
  zoomInView,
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
});
