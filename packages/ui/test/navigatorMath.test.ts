import { describe, expect, it } from 'vitest';

import {
  clampNavZoomPercent,
  computeNavLayout,
  panToNavPoint,
} from '../src/panels/navigator/navigatorMath.js';

describe('navigatorMath', () => {
  it('fits document into nav and places view rect', () => {
    // pad=4 → avail 192×92; limited by height: 92/500 = 0.184
    const layout = computeNavLayout(
      1000,
      500,
      1,
      0,
      0,
      400,
      300,
      200,
      100,
    );
    expect(layout).not.toBeNull();
    expect(layout!.scale).toBeCloseTo(0.184, 5);
    expect(layout!.width).toBeCloseTo(400 * 0.184, 5);
    expect(layout!.height).toBeCloseTo(300 * 0.184, 5);
  });

  it('panToNavPoint centres view on clicked doc point', () => {
    const layout = computeNavLayout(
      200,
      200,
      1,
      0,
      0,
      100,
      100,
      100,
      100,
      0,
    )!;
    // Click centre of nav thumbnail ≈ doc 100,100
    const mid = layout.ox + 100 * layout.scale;
    const p = panToNavPoint(mid, mid, layout, 1, 100, 100, 200, 200);
    expect(p.panX).toBeCloseTo(50, 0);
    expect(p.panY).toBeCloseTo(50, 0);
  });

  it('clamps zoom percent', () => {
    expect(clampNavZoomPercent(0)).toBe(1);
    expect(clampNavZoomPercent(99999)).toBe(6400);
    expect(clampNavZoomPercent(125.4)).toBe(125);
  });
});
