import { describe, expect, it } from 'vitest';

import {
  brightnessContrastJson,
  exposureJson,
  levelsParamsJson,
  lutBytesToMaster,
} from '../src/dialogs/AdjustDialogs.js';
import { pointsToLut } from '../src/widgets/CurveEditor.js';

describe('adjust dialogs helpers P3-19', () => {
  it('levelsParamsJson clamps', () => {
    const j = JSON.parse(levelsParamsJson(-1, 2, 0)) as {
      black: number;
      white: number;
      gamma: number;
    };
    expect(j.black).toBe(0);
    expect(j.white).toBe(1);
    expect(j.gamma).toBe(0.1);
  });

  it('brightnessContrastJson clamps', () => {
    const j = JSON.parse(brightnessContrastJson(999, -999)) as {
      brightness: number;
      contrast: number;
    };
    expect(j.brightness).toBe(150);
    expect(j.contrast).toBe(-100);
  });

  it('lutBytesToMaster identity', () => {
    const lut = pointsToLut([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ]);
    const master = lutBytesToMaster(lut);
    expect(master).toHaveLength(256);
    expect(master[0]).toBe(0);
    expect(master[255]).toBeCloseTo(1, 5);
  });

  it('exposureJson clamps', () => {
    const j = JSON.parse(exposureJson(99, -9, 0)) as {
      exposure: number;
      offset: number;
      gamma: number;
    };
    expect(j.exposure).toBe(5);
    expect(j.offset).toBe(-0.5);
    expect(j.gamma).toBe(0.1);
  });
});
