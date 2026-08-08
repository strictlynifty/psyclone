import { describe, expect, it } from 'vitest';

import { applyImageRgba } from '../src/export/applyImage.js';

describe('applyImageRgba', () => {
  it('normal replaces with opacity', () => {
    const dest = new Uint8Array([0, 0, 0, 255]);
    const src = new Uint8Array([100, 150, 200, 255]);
    const out = applyImageRgba(dest, src, {
      channel: 'rgb',
      blending: 'normal',
      opacity: 100,
      invert: false,
    });
    expect([...out]).toEqual([100, 150, 200, 255]);
  });

  it('multiply blends', () => {
    const dest = new Uint8Array([200, 200, 200, 255]);
    const src = new Uint8Array([128, 128, 128, 255]);
    const out = applyImageRgba(dest, src, {
      channel: 'rgb',
      blending: 'multiply',
      opacity: 100,
      invert: false,
    });
    expect(out[0]).toBe(Math.round((128 * 200) / 255));
  });

  it('gray channel uses Rec.709', () => {
    const dest = new Uint8Array([0, 0, 0, 255]);
    const src = new Uint8Array([255, 0, 0, 255]);
    const out = applyImageRgba(dest, src, {
      channel: 'gray',
      blending: 'normal',
      opacity: 100,
      invert: false,
    });
    const y = Math.round(0.2126 * 255);
    expect(out[0]).toBe(y);
    expect(out[1]).toBe(y);
    expect(out[2]).toBe(y);
  });

  it('invert source before blend', () => {
    const dest = new Uint8Array([0, 0, 0, 255]);
    const src = new Uint8Array([0, 0, 0, 255]);
    const out = applyImageRgba(dest, src, {
      channel: 'rgb',
      blending: 'normal',
      opacity: 100,
      invert: true,
    });
    expect([...out.slice(0, 3)]).toEqual([255, 255, 255]);
  });

  it('adversarial short buffer returns empty', () => {
    expect(
      applyImageRgba(new Uint8Array(2), new Uint8Array(2), {
        channel: 'rgb',
        blending: 'normal',
        opacity: 50,
        invert: false,
      }).length,
    ).toBe(0);
  });
});
