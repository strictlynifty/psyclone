import { describe, expect, it } from 'vitest';

import { assessInkHealth } from '../src/viewport/input/pen.js';
import {
  flattenCubic,
  flattenPenAnchors,
  type PenAnchor,
} from '../src/viewport/usePenTool.js';

describe('Windows Ink detection P2-22', () => {
  it('flags stuck 0.5 pressure', () => {
    const samples = Array.from({ length: 10 }, () => ({
      pointerType: 'pen',
      pressure: 0.5,
      tiltX: 0,
      tiltY: 0,
      twist: 0,
    }));
    const h = assessInkHealth(samples);
    expect(h.suspectInkCheckbox).toBe(true);
    expect(h.message).toContain('Windows Ink');
  });

  it('accepts varying pressure', () => {
    const samples = [0.1, 0.4, 0.9, 0.2, 0.7, 0.3, 0.8, 0.5].map((pressure) => ({
      pointerType: 'pen',
      pressure,
      tiltX: 0,
      tiltY: 0,
      twist: 0,
    }));
    expect(assessInkHealth(samples).suspectInkCheckbox).toBe(false);
  });
});

describe('Pen Bézier flatten P3-12', () => {
  it('flattenCubic returns endpoints and intermediate samples for a curve', () => {
    const pts = flattenCubic([0, 0], [50, 100], [100, 100], [150, 0], 0.5);
    expect(pts[0]).toEqual([0, 0]);
    expect(pts[pts.length - 1]).toEqual([150, 0]);
    expect(pts.length).toBeGreaterThan(2);
  });

  it('flattenPenAnchors emits even-length coord list', () => {
    const anchors: PenAnchor[] = [
      { x: 0, y: 0, outX: 10, outY: 20, inX: 0, inY: 0 },
      { x: 40, y: 40, outX: 50, outY: 30, inX: 30, inY: 50 },
      { x: 80, y: 0, outX: 80, outY: 0, inX: 70, inY: 10 },
    ];
    const open = flattenPenAnchors(anchors, false);
    expect(open.length % 2).toBe(0);
    expect(open.length).toBeGreaterThanOrEqual(6);
    const closed = flattenPenAnchors(anchors, true);
    expect(closed.length).toBeGreaterThan(open.length);
  });
});