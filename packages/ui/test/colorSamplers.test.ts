import { describe, expect, it, beforeEach } from 'vitest';

import {
  addColorSampler,
  canAddColorSampler,
  clearColorSamplers,
  listColorSamplers,
  MAX_COLOR_SAMPLERS,
  removeColorSampler,
  updateColorSamplerRgba,
} from '../src/color/colorSamplers.js';

describe('colorSamplers', () => {
  beforeEach(() => {
    clearColorSamplers();
  });

  it('adds up to MAX (10) and drops oldest', () => {
    expect(MAX_COLOR_SAMPLERS).toBe(10);
    for (let i = 0; i < MAX_COLOR_SAMPLERS + 2; i++) {
      addColorSampler(i, i * 2, [i % 256, 0, 0, 255]);
    }
    const list = listColorSamplers();
    expect(list).toHaveLength(MAX_COLOR_SAMPLERS);
    expect(list[0]?.x).toBe(2); // 0 and 1 dropped
    expect(list[list.length - 1]?.x).toBe(MAX_COLOR_SAMPLERS + 1);
  });

  it('updates rgba without moving position', () => {
    addColorSampler(10, 20, [1, 2, 3, 255]);
    const id = listColorSamplers()[0]!.id;
    updateColorSamplerRgba(id, [9, 8, 7, 128]);
    const s = listColorSamplers()[0]!;
    expect(s.x).toBe(10);
    expect(s.y).toBe(20);
    expect(s.r).toBe(9);
    expect(s.a).toBe(128);
  });

  it('remove and canAdd', () => {
    expect(canAddColorSampler(0)).toBe(true);
    expect(canAddColorSampler(MAX_COLOR_SAMPLERS)).toBe(false);
    addColorSampler(0, 0, [0, 0, 0, 255]);
    const id = listColorSamplers()[0]!.id;
    removeColorSampler(id);
    expect(listColorSamplers()).toHaveLength(0);
  });
});
