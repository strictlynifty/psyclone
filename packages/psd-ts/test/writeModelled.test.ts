import { describe, expect, it } from 'vitest';

import {
  buildAdjustmentDescriptor,
  buildShapeFillStrokeTagged,
  writeModelledPsd,
} from '../src/index.js';

describe('modelled PSD write P3-29', () => {
  it('buildAdjustmentDescriptor encodes posterize levels', () => {
    const bytes = buildAdjustmentDescriptor('posterize', { levels: 4 });
    expect(bytes.byteLength).toBeGreaterThan(8);
    // version u32 prefix
    expect(bytes[3]).toBe(16);
  });

  it('buildShapeFillStrokeTagged produces SoCo and vstk', () => {
    const tags = buildShapeFillStrokeTagged({
      fillRgb: [255, 0, 0],
      strokeRgb: [0, 0, 0],
      strokeWidth: 2,
    });
    expect(tags.SoCo).toBeDefined();
    expect(tags.vstk).toBeDefined();
    expect(tags.SoCo!.byteLength).toBeGreaterThan(4);
  });

  it('writeModelledPsd includes adjustment tagged map', () => {
    const rgba = new Uint8Array(4 * 4 * 4);
    rgba.fill(255);
    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'Adj',
          top: 0,
          left: 0,
          bottom: 4,
          right: 4,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'adjustment',
          adjustmentKind: 'posterize',
          adjustmentParams: { levels: 4 },
        },
      ],
    });
    expect(psd[0]).toBe(0x38); // '8'
    expect(taggedByLayerIndex[0]?.SoCo || taggedByLayerIndex[0]?.CgEd).toBeTruthy();
  });
});
