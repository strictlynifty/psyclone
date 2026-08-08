import { describe, expect, it } from 'vitest';

import { IDENTITY_CUBE_2, inspectCubeText } from '../src/filters/cubeLut.js';

describe('cubeLut P3-19', () => {
  it('accepts identity size-2', () => {
    const h = inspectCubeText(IDENTITY_CUBE_2);
    expect(h.ok).toBe(true);
    expect(h.size).toBe(2);
    expect(h.dataLines).toBeGreaterThanOrEqual(8);
  });

  it('rejects missing size', () => {
    const h = inspectCubeText('0 0 0\n1 1 1\n');
    expect(h.ok).toBe(false);
  });

  it('rejects short table adversarially', () => {
    const h = inspectCubeText('LUT_3D_SIZE 2\n0 0 0\n1 0 0\n');
    expect(h.ok).toBe(false);
    expect(h.reason).toMatch(/short/i);
  });

  it('rejects 1D LUTs', () => {
    const h = inspectCubeText('LUT_1D_SIZE 2\n0\n1\n');
    expect(h.ok).toBe(false);
  });
});
