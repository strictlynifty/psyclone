import { describe, expect, it } from 'vitest';

import {
  brightnessContrastJson,
  colorBalanceJson,
  exposureJson,
  hueSaturationJson,
  levelsParamsJson,
  lutBytesToMaster,
  shadowsHighlightsJson,
  smartSharpenJson,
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

  it('hueSaturationJson clamps', () => {
    const j = JSON.parse(hueSaturationJson(999, -200, 50)) as {
      hue: number;
      saturation: number;
      lightness: number;
    };
    expect(j.hue).toBe(180);
    expect(j.saturation).toBe(-100);
    expect(j.lightness).toBe(50);
  });

  it('shadowsHighlightsJson clamps', () => {
    const j = JSON.parse(shadowsHighlightsJson(-5, 200)) as {
      shadows: number;
      highlights: number;
    };
    expect(j.shadows).toBe(0);
    expect(j.highlights).toBe(100);
  });

  it('colorBalanceJson midtones', () => {
    const j = JSON.parse(colorBalanceJson(40, -20, 0)) as {
      midtones: number[];
    };
    expect(j.midtones).toEqual([40, -20, 0]);
  });

  it('smartSharpenJson clamps', () => {
    const j = JSON.parse(smartSharpenJson(99, -1, 300)) as {
      radius: number;
      amount: number;
      threshold: number;
    };
    expect(j.radius).toBe(20);
    expect(j.amount).toBe(0);
    expect(j.threshold).toBe(255);
  });

  it('replaceColorJson and photoFilterJson', async () => {
    const { replaceColorJson, photoFilterJson } = await import(
      '../src/dialogs/AdjustDialogs.js'
    );
    const rc = JSON.parse(replaceColorJson(999, -1, 300, 0, 0, 0, 0)) as {
      fuzziness: number;
      targetR: number;
    };
    expect(rc.fuzziness).toBe(200);
    expect(rc.targetR).toBe(0);
    const pf = JSON.parse(photoFilterJson(200, 300, -1, 50, false)) as {
      density: number;
      r: number;
      g: number;
      preserveLuminosity: boolean;
    };
    expect(pf.density).toBe(100);
    expect(pf.r).toBe(255);
    expect(pf.g).toBe(0);
    expect(pf.preserveLuminosity).toBe(false);
  });

  it('vibranceJson clamps', async () => {
    const { vibranceJson } = await import('../src/dialogs/AdjustDialogs.js');
    const j = JSON.parse(vibranceJson(200, -200)) as {
      vibrance: number;
      saturation: number;
    };
    expect(j.vibrance).toBe(100);
    expect(j.saturation).toBe(-100);
  });

  it('blackAndWhiteJson and channelMixerJson', async () => {
    const { blackAndWhiteJson, channelMixerJson } = await import(
      '../src/dialogs/AdjustDialogs.js'
    );
    const bw = JSON.parse(blackAndWhiteJson(-10, 300, 50)) as {
      red: number;
      green: number;
      blue: number;
    };
    expect(bw.red).toBe(0);
    expect(bw.green).toBe(200);
    expect(bw.blue).toBe(50);
    const cm = JSON.parse(channelMixerJson(999, -999, 0, 10, true)) as {
      red: number;
      green: number;
      monochrome: boolean;
    };
    expect(cm.red).toBe(200);
    expect(cm.green).toBe(-200);
    expect(cm.monochrome).toBe(true);
  });

  it('selectiveColorJson clamps', async () => {
    const { selectiveColorJson } = await import(
      '../src/dialogs/AdjustDialogs.js'
    );
    const j = JSON.parse(selectiveColorJson(200, -200, 0, 50)) as {
      cyan: number;
      magenta: number;
      black: number;
    };
    expect(j.cyan).toBe(100);
    expect(j.magenta).toBe(-100);
    expect(j.black).toBe(50);
  });

  it('surface/motion/usm/offset/gradientMap json helpers', async () => {
    const {
      surfaceBlurJson,
      motionBlurJson,
      unsharpMaskJson,
      offsetFilterJson,
      gradientMapJson,
    } = await import('../src/dialogs/AdjustDialogs.js');
    expect(JSON.parse(surfaceBlurJson(99, 0))).toMatchObject({
      radius: 50,
      threshold: 1,
    });
    expect(JSON.parse(motionBlurJson(0, 400))).toMatchObject({
      length: 1,
      angle: 360,
    });
    expect(JSON.parse(unsharpMaskJson(0, 99))).toMatchObject({
      radius: 0.1,
      amount: 5,
    });
    expect(JSON.parse(offsetFilterJson(10.7, -3.2))).toEqual({
      dx: 11,
      dy: -3,
    });
    expect(
      JSON.parse(gradientMapJson([0, 0, 40], [255, 220, 180])),
    ).toEqual({ black: [0, 0, 40], white: [255, 220, 180] });
  });

  it('addNoiseJson clamps', async () => {
    const { addNoiseJson } = await import('../src/dialogs/AdjustDialogs.js');
    const j = JSON.parse(addNoiseJson(2, -5)) as {
      amount: number;
      seed: number;
    };
    expect(j.amount).toBe(1);
    expect(j.seed).toBe(1);
  });

  it('customFilterJson identity and emboss preset', async () => {
    const {
      customFilterJson,
      customIdentityPreset,
      customEmbossPreset,
    } = await import('../src/dialogs/AdjustDialogs.js');
    const id = JSON.parse(
      customFilterJson(customIdentityPreset(), 1, 0),
    ) as Record<string, number>;
    expect(id.k4).toBe(1);
    expect(id.k0).toBe(0);
    expect(id.scale).toBe(1);
    const emb = customEmbossPreset();
    expect(emb).toHaveLength(9);
    expect(emb[0]).toBe(-2);
  });
});
