import { describe, expect, it } from 'vitest';

import {
  buildAdjustmentDescriptor,
  buildGradientFillTagged,
  buildShapeFillStrokeTagged,
  ingestPsd,
  writeModelledPsd,
} from '../src/index.js';

describe('modelled PSD write P3-29', () => {
  it('buildAdjustmentDescriptor encodes posterize levels', () => {
    const bytes = buildAdjustmentDescriptor('posterize', { levels: 4 });
    expect(bytes.byteLength).toBeGreaterThan(8);
    // version u32 prefix
    expect(bytes[3]).toBe(16);
  });

  it('encodes channelMixer photoFilter gradientMap selectiveColor', () => {
    for (const [kind, params] of [
      ['channelMixer', { monochrome: true, red: 40, green: 40, blue: 20 }],
      ['photoFilter', { density: 50, r: 200, g: 100, b: 0 }],
      ['gradientMap', { dither: true, reverse: false }],
      ['selectiveColor', { cyan: 10, magenta: -5, yellow: 0, black: 0 }],
      ['equalize', {}],
    ] as const) {
      const bytes = buildAdjustmentDescriptor(kind, params as Record<string, number | boolean>);
      expect(bytes.byteLength, kind).toBeGreaterThan(12);
      expect(bytes[3], kind).toBe(16);
    }
  });

  it('buildGradientFillTagged writes GdFl-shaped payload', () => {
    const g = buildGradientFillTagged({ angleDeg: 45, scale: 80, reverse: true });
    expect(g.byteLength).toBeGreaterThan(16);
    expect(g[3]).toBe(16);
  });

  it('buildShapeFillStrokeTagged produces SoCo, vstk, and optional vmsk', () => {
    const tags = buildShapeFillStrokeTagged({
      fillRgb: [255, 0, 0],
      strokeRgb: [0, 0, 0],
      strokeWidth: 2,
      vectorMaskRect: { top: 0, left: 0, bottom: 10, right: 20 },
    });
    expect(tags.SoCo).toBeDefined();
    expect(tags.vstk).toBeDefined();
    expect(tags.vmsk).toBeDefined();
    expect(tags.vmsk!.byteLength).toBeGreaterThan(4 + 26);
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

  it('multi-layer fill + gradient fill + shape + adj write re-opens via ingest', () => {
    const rgba = new Uint8Array(8 * 8 * 4);
    rgba.fill(200);
    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: 8,
      height: 8,
      layers: [
        {
          name: 'Solid',
          top: 0,
          left: 0,
          bottom: 8,
          right: 8,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'fill',
          fillRgb: [10, 20, 30],
        },
        {
          name: 'Grad',
          top: 0,
          left: 0,
          bottom: 8,
          right: 8,
          opacity: 200,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'fill',
          fillGradient: { angleDeg: 90, scale: 100 },
        },
        {
          name: 'Shape',
          top: 1,
          left: 1,
          bottom: 7,
          right: 7,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba: rgba.subarray(0, 6 * 6 * 4),
          kind: 'shape',
          fillRgb: [255, 0, 0],
          strokeRgb: [0, 0, 0],
          strokeWidth: 1,
        },
        {
          name: 'BC',
          top: 0,
          left: 0,
          bottom: 8,
          right: 8,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'adjustment',
          adjustmentKind: 'brightnessContrast',
          adjustmentParams: { brightness: 10, contrast: 5 },
        },
      ],
    });
    expect(taggedByLayerIndex[0]?.SoCo).toBeDefined();
    expect(taggedByLayerIndex[1]?.GdFl).toBeDefined();
    expect(taggedByLayerIndex[2]?.SoCo).toBeDefined();
    expect(taggedByLayerIndex[2]?.vstk).toBeDefined();
    expect(taggedByLayerIndex[2]?.vmsk).toBeDefined();
    expect(taggedByLayerIndex[3]?.CgEd || taggedByLayerIndex[3]?.SoCo).toBeDefined();
    // Adversarial: must re-open without throw
    const doc = ingestPsd(psd);
    expect(doc.width).toBe(8);
    expect(doc.height).toBe(8);
    expect(doc.roots.length).toBeGreaterThan(0);
  });
});
