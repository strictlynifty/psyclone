import { describe, expect, it } from 'vitest';

import { assessInkHealth } from '../src/viewport/input/pen.js';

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