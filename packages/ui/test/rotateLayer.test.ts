import { describe, expect, it } from 'vitest';

import {
  nudgeDelta,
  nudgeStep,
  rotateBoundsAboutCenter,
} from '../src/layers/rotateLayer.js';

describe('rotateBoundsAboutCenter', () => {
  it('90 CW swaps axes and keeps centre', () => {
    // centre 50,50; 40×20 → after 90: 20×40 centred
    const r = rotateBoundsAboutCenter(
      { x: 30, y: 40, width: 40, height: 20 },
      1,
    );
    expect(r.rotationDeg).toBe(90);
    expect(r.bounds.width).toBe(20);
    expect(r.bounds.height).toBe(40);
    expect(r.bounds.x + r.bounds.width / 2).toBeCloseTo(50, 5);
    expect(r.bounds.y + r.bounds.height / 2).toBeCloseTo(50, 5);
  });

  it('180 keeps size', () => {
    const r = rotateBoundsAboutCenter(
      { x: 10, y: 20, width: 30, height: 40 },
      2,
    );
    expect(r.rotationDeg).toBe(180);
    expect(r.bounds.width).toBe(30);
    expect(r.bounds.height).toBe(40);
  });

  it('CCW is three CW', () => {
    const a = rotateBoundsAboutCenter({ x: 0, y: 0, width: 10, height: 4 }, -1);
    const b = rotateBoundsAboutCenter({ x: 0, y: 0, width: 10, height: 4 }, 3);
    expect(a.rotationDeg).toBe(b.rotationDeg);
    expect(a.bounds).toEqual(b.bounds);
  });
});

describe('nudge', () => {
  it('shift multiplies step', () => {
    expect(nudgeStep(false)).toBe(1);
    expect(nudgeStep(true)).toBe(10);
  });

  it('maps arrow keys', () => {
    expect(nudgeDelta('ArrowLeft', false)).toEqual({ dx: -1, dy: 0 });
    expect(nudgeDelta('ArrowRight', true)).toEqual({ dx: 10, dy: 0 });
    expect(nudgeDelta('ArrowUp', false)).toEqual({ dx: 0, dy: -1 });
    expect(nudgeDelta('a', false)).toBeNull();
  });
});
