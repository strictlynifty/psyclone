import { describe, expect, it } from 'vitest';

import { buildRulerTicks, niceDocStep, RULER_SIZE_PX } from '../src/viewport/rulers.js';

describe('rulers', () => {
  it('exports 18px size per 02 §6.4', () => {
    expect(RULER_SIZE_PX).toBe(18);
  });

  it('picks nice steps', () => {
    // target ~60 CSS px per major tick
    expect(niceDocStep(1)).toBe(100); // raw 60 → 100
    expect(niceDocStep(2)).toBe(50); // raw 30 → 50
    expect(niceDocStep(10)).toBe(10); // raw 6 → 10
  });

  it('emits major ticks at step multiples', () => {
    const ticks = buildRulerTicks(1, 0, 200, 500);
    expect(ticks.length).toBeGreaterThan(5);
    const majors = ticks.filter((t) => t.major);
    expect(majors.length).toBeGreaterThan(1);
    expect(majors.every((t) => t.doc % 100 === 0 || t.doc === 0)).toBe(true);
  });
});
