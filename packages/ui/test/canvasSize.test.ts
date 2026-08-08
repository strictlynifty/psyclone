import { describe, expect, it } from 'vitest';

import {
  canvasContentOffset,
  canvasShrinkCrop,
  clampDocRect,
  parseCanvasAnchor,
  unionDocRects,
} from '../src/layers/canvasSize.js';

describe('canvasSize geometry', () => {
  it('parses anchors', () => {
    expect(parseCanvasAnchor('c')).toBe('c');
    expect(parseCanvasAnchor('NW')).toBe('nw');
    expect(parseCanvasAnchor('7')).toBe('nw');
    expect(parseCanvasAnchor('se')).toBe('se');
    expect(parseCanvasAnchor(null)).toBe('c');
  });

  it('centres expand padding', () => {
    const o = canvasContentOffset(100, 80, 200, 100, 'c');
    expect(o.dx).toBe(50);
    expect(o.dy).toBe(10);
  });

  it('nw expand keeps origin', () => {
    expect(canvasContentOffset(100, 80, 200, 100, 'nw')).toEqual({
      dx: 0,
      dy: 0,
    });
  });

  it('se expand pushes content to bottom-right', () => {
    expect(canvasContentOffset(100, 80, 200, 100, 'se')).toEqual({
      dx: 100,
      dy: 20,
    });
  });

  it('centre shrink crop', () => {
    const crop = canvasShrinkCrop(200, 100, 100, 50, 'c');
    expect(crop).toEqual({ x: 50, y: 25, width: 100, height: 50 });
  });

  it('nw shrink keeps top-left', () => {
    expect(canvasShrinkCrop(200, 100, 100, 50, 'nw')).toEqual({
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    });
  });

  it('returns null when expand needed', () => {
    expect(canvasShrinkCrop(100, 100, 200, 100, 'c')).toBeNull();
  });

  it('unions content rects for Trim', () => {
    // y: 20..60 and 50..55 → 20..60 (height 40); x: 5..40 (width 35)
    expect(
      unionDocRects([
        { x: 10, y: 20, width: 30, height: 40 },
        { x: 5, y: 50, width: 10, height: 5 },
      ]),
    ).toEqual({ x: 5, y: 20, width: 35, height: 40 });
  });

  it('clamps trim rect to document', () => {
    expect(clampDocRect({ x: -5, y: 0, width: 20, height: 10 }, 100, 50)).toEqual({
      x: 0,
      y: 0,
      width: 15,
      height: 10,
    });
    expect(clampDocRect({ x: 90, y: 0, width: 20, height: 10 }, 100, 50)).toEqual({
      x: 90,
      y: 0,
      width: 10,
      height: 10,
    });
  });
});
