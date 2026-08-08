import { describe, expect, it } from 'vitest';

import {
  planTypeOnPath,
  planTypeOnPathForText,
  rasterizeTypeOnPath,
} from '../src/tools/type/typeOnPath.js';

describe('type on path P3-18', () => {
  it('samples along a horizontal line', () => {
    const p = planTypeOnPath([0, 0, 100, 0], 3);
    expect(p.ok).toBe(true);
    expect(p.samples).toHaveLength(3);
    expect(p.samples[0]!.x).toBeCloseTo(0, 5);
    expect(p.samples[1]!.x).toBeCloseTo(50, 5);
    expect(p.samples[2]!.x).toBeCloseTo(100, 5);
    expect(p.samples[0]!.angleDeg).toBeCloseTo(0, 5);
  });

  it('rejects empty path', () => {
    expect(planTypeOnPath([], 2).ok).toBe(false);
    expect(planTypeOnPath([0, 0], 2).ok).toBe(false);
  });

  it('places chars by advance along path', () => {
    const p = planTypeOnPathForText([0, 0, 200, 0], 'AB', () => 10);
    expect(p.ok).toBe(true);
    expect(p.samples).toHaveLength(2);
    expect(p.samples[0]!.char).toBe('A');
    expect(p.samples[0]!.x).toBeCloseTo(5, 5);
    expect(p.samples[1]!.x).toBeCloseTo(15, 5);
  });

  it('rasterizeTypeOnPath returns buffer when canvas available', () => {
    const r = rasterizeTypeOnPath([10, 40, 200, 40], 'Hi', 'sans-serif', 24, [
      0, 0, 0, 255,
    ]);
    // jsdom may or may not support 2d fully
    if (r) {
      expect(r.width).toBeGreaterThan(0);
      expect(r.pixels.length).toBe(r.width * r.height * 4);
    }
  });

  it('samples diagonal path tangent angle', () => {
    const p = planTypeOnPath([0, 0, 100, 100], 2);
    expect(p.ok).toBe(true);
    expect(p.samples[0]!.angleDeg).toBeCloseTo(45, 4);
  });

  it('stops placing when text exceeds path length', () => {
    const p = planTypeOnPathForText([0, 0, 20, 0], 'ABCDEF', () => 10);
    expect(p.ok).toBe(true);
    // mid of each char is at dist+5; total 20 → only first two fit
    expect(p.samples.length).toBeLessThanOrEqual(2);
  });
});
