import { describe, expect, it } from 'vitest';

import { readPsdTier2, writePsdTier2 } from '../src/index.js';

describe('PSD write Tier 2 P2-32', () => {
  it('round-trips a single solid layer via our reader', () => {
    const w = 2;
    const h = 2;
    const rgba = new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]);
    const buf = writePsdTier2({
      width: w,
      height: h,
      layers: [
        {
          name: 'Red',
          top: 0,
          left: 0,
          bottom: h,
          right: w,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
        },
      ],
      compositeRgba: rgba,
    });
    expect(buf[0]).toBe(0x38);
    const r = readPsdTier2(buf);
    expect(r.header.width).toBe(2);
    expect(r.layers.length).toBe(1);
    expect(r.layers[0]!.name).toBe('Red');
    expect(r.layers[0]!.opacity).toBe(255);
  });
});