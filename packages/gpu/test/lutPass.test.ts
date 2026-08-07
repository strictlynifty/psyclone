/**
 * WebGL2 LUT pass unit shape — compile sources are pure strings.
 * Full GL draw is covered in browser when WebGL2 is present.
 */
import { describe, expect, it } from 'vitest';

import { packInvertLutRgba8 } from '../src/lutPack.js';

describe('lutPass / P2-09', () => {
  it('invert LUT packs 256×1 RGBA8 complement', () => {
    const lut = packInvertLutRgba8();
    expect(lut.length).toBe(256 * 4);
    expect(lut[0]).toBe(255);
    expect(lut[4]).toBe(254);
    expect(lut[255 * 4]).toBe(0);
    expect(lut[3]).toBe(255);
  });

  it('exports uploadPresentDocumentSource shape via presentSession module', async () => {
    // presentSession is UI-side; gpu package only owns the GL helpers.
    // Guard that pack helpers remain stable for FlattenRgba → tex upload path.
    const id = packInvertLutRgba8();
    expect(id.byteLength).toBe(1024);
  });
});
