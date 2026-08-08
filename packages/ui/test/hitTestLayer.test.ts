import { describe, expect, it } from 'vitest';

import { hitTestLayerAabb } from '../src/layers/hitTestLayer.js';

describe('hitTestLayerAabb', () => {
  const layers = [
    { id: 'bottom', x: 0, y: 0, width: 100, height: 100, z: 0 },
    { id: 'top', x: 20, y: 20, width: 40, height: 40, z: 1 },
  ];

  it('picks topmost overlapping layer', () => {
    expect(hitTestLayerAabb(30, 30, layers)).toBe('top');
  });

  it('falls through to lower layer', () => {
    expect(hitTestLayerAabb(5, 5, layers)).toBe('bottom');
  });

  it('misses empty space', () => {
    expect(hitTestLayerAabb(200, 200, layers)).toBeNull();
  });

  it('skips zero-area bounds', () => {
    expect(
      hitTestLayerAabb(1, 1, [
        { id: 'empty', x: 0, y: 0, width: 0, height: 0, z: 9 },
        { id: 'ok', x: 0, y: 0, width: 10, height: 10, z: 0 },
      ]),
    ).toBe('ok');
  });

  it('prefers higher z on exact edge of lower (half-open max)', () => {
    // Point on exclusive max edge of bottom is outside bottom; only top if covered.
    expect(hitTestLayerAabb(100, 50, layers)).toBeNull();
    expect(hitTestLayerAabb(99.5, 50, layers)).toBe('bottom');
  });
});
