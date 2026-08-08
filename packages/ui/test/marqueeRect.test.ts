import { describe, expect, it } from 'vitest';

import {
  clampMarqueeToDoc,
  marqueeRectFromDrag,
} from '../src/layers/marqueeRect.js';

describe('marqueeRectFromDrag', () => {
  it('normal free drag', () => {
    expect(marqueeRectFromDrag(10, 20, 40, 50)).toEqual({
      x: 10,
      y: 20,
      width: 30,
      height: 30,
    });
  });

  it('normalizes inverted drag', () => {
    expect(marqueeRectFromDrag(40, 50, 10, 20)).toEqual({
      x: 10,
      y: 20,
      width: 30,
      height: 30,
    });
  });

  it('Shift constrains to square using max side', () => {
    const r = marqueeRectFromDrag(0, 0, 30, 10, { constrain: true });
    expect(r.width).toBe(30);
    expect(r.height).toBe(30);
  });

  it('Alt draws from centre', () => {
    const r = marqueeRectFromDrag(50, 50, 70, 60, { fromCenter: true });
    expect(r).toEqual({ x: 30, y: 40, width: 40, height: 20 });
  });

  it('Shift+Alt square from centre', () => {
    const r = marqueeRectFromDrag(50, 50, 70, 55, {
      constrain: true,
      fromCenter: true,
    });
    // max(|20|,|5|)=20 → half extents 20
    expect(r.width).toBe(40);
    expect(r.height).toBe(40);
    expect(r.x).toBe(30);
    expect(r.y).toBe(30);
  });
});

describe('clampMarqueeToDoc', () => {
  it('clamps negative origin', () => {
    const r = clampMarqueeToDoc({ x: -5, y: -2, width: 20, height: 10 }, 100, 80);
    expect(r.x).toBe(0);
    expect(r.y).toBe(0);
    expect(r.width).toBe(15);
    expect(r.height).toBe(8);
  });

  it('clamps overflow', () => {
    const r = clampMarqueeToDoc({ x: 90, y: 70, width: 50, height: 50 }, 100, 80);
    expect(r.x + r.width).toBeLessThanOrEqual(100);
    expect(r.y + r.height).toBeLessThanOrEqual(80);
  });
});
