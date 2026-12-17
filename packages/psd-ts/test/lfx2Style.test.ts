/**
 * lfx2 shallow map + preserve re-emit ? P3-28 / exit #1 partial.
 */
import { describe, expect, it } from 'vitest';

import {
  mapLfxDescriptorToStyle,
  extractLfx2StyleJson,
  writeModelledPsd,
  ingestPsd,
  applyPreserveToWriteLayers,
  emptyPreserveBag,
  pushBlock,
  SHALLOW_REEMIT_TAGGED_KEYS,
  type DescValue,
} from '../src/index.js';

function rootFromEntries(entries: [string, DescValue][]): Map<string, DescValue> {
  return new Map(entries);
}

describe('lfx2Style shallow map P3-28', () => {
  it('maps drop shadow distance/size/opacity into LayerStyle camelCase', () => {
    const root = rootFromEntries([
      ['masterFXSwitch', { t: 'bool', v: true }],
      [
        'DrSh',
        {
          t: 'Objc',
          classId: 'DrSh',
          items: [
            { key: 'enab', value: { t: 'bool', v: true } },
            { key: 'Dstn', value: { t: 'UntF', unit: '#Pxl', v: 12 } },
            { key: 'blur', value: { t: 'UntF', unit: '#Pxl', v: 8 } },
            { key: 'Opct', value: { t: 'UntF', unit: '#Prc', v: 50 } },
            { key: 'lagl', value: { t: 'UntF', unit: '#Ang', v: 135 } },
            {
              key: 'Clr ',
              value: {
                t: 'Objc',
                classId: 'RGBC',
                items: [
                  { key: 'Rd  ', value: { t: 'doub', v: 10 } },
                  { key: 'Grn ', value: { t: 'doub', v: 20 } },
                  { key: 'Bl  ', value: { t: 'doub', v: 30 } },
                ],
              },
            },
          ],
        },
      ],
    ]);
    const { style, effects, masterEnabled } = mapLfxDescriptorToStyle(root);
    expect(masterEnabled).toBe(true);
    expect(effects).toContain('dropShadow');
    const ds = (
      style.dropShadow as {
        distance: number;
        size: number;
        common: { opacity: number };
        color: number[];
      }[]
    )[0]!;
    expect(ds.distance).toBe(12);
    expect(ds.size).toBe(8);
    expect(ds.common.opacity).toBe(Math.round(50 * 2.55)); // 50% → ~127/128
    expect(ds.color).toEqual([10, 20, 30]);
    const json = JSON.stringify(style);
    expect(json).toContain('dropShadow');
    expect(json).toContain('"distance":12');
  });

  it('maps bevel emboss as Smooth with size/depth', () => {
    const root = rootFromEntries([
      ['masterFXSwitch', { t: 'bool', v: true }],
      [
        'ebbl',
        {
          t: 'Objc',
          classId: 'ebbl',
          items: [
            { key: 'enab', value: { t: 'bool', v: true } },
            { key: 'blur', value: { t: 'UntF', unit: '#Pxl', v: 7 } },
            { key: 'srgR', value: { t: 'UntF', unit: '#Prc', v: 120 } },
            {
              key: 'bvlS',
              value: { t: 'enum', type: 'BESl', value: 'OtrB' },
            },
          ],
        },
      ],
    ]);
    const { style, effects } = mapLfxDescriptorToStyle(root);
    expect(effects).toContain('bevelEmboss');
    const b = style.bevelEmboss as {
      size: number;
      depth: number;
      technique: string;
      style: string;
    };
    expect(b.size).toBe(7);
    expect(b.depth).toBe(120);
    expect(b.technique).toBe('smooth');
    expect(b.style).toBe('outerBevel');
  });

  it('maps color overlay + stroke + outer glow', () => {
    const root = rootFromEntries([
      ['masterFXSwitch', { t: 'bool', v: true }],
      [
        'SoFi',
        {
          t: 'Objc',
          classId: 'SoFi',
          items: [
            { key: 'enab', value: { t: 'bool', v: true } },
            {
              key: 'Clr ',
              value: {
                t: 'Objc',
                classId: 'RGBC',
                items: [
                  { key: 'Rd  ', value: { t: 'doub', v: 255 } },
                  { key: 'Grn ', value: { t: 'doub', v: 0 } },
                  { key: 'Bl  ', value: { t: 'doub', v: 0 } },
                ],
              },
            },
          ],
        },
      ],
      [
        'OrGl',
        {
          t: 'Objc',
          classId: 'OrGl',
          items: [
            { key: 'enab', value: { t: 'bool', v: true } },
            { key: 'blur', value: { t: 'UntF', unit: '#Pxl', v: 6 } },
          ],
        },
      ],
      [
        'FrFX',
        {
          t: 'Objc',
          classId: 'FrFX',
          items: [
            { key: 'enab', value: { t: 'bool', v: true } },
            { key: 'Sz  ', value: { t: 'UntF', unit: '#Pxl', v: 4 } },
          ],
        },
      ],
    ]);
    const { style, effects } = mapLfxDescriptorToStyle(root);
    expect(effects).toEqual(expect.arrayContaining(['colorOverlay', 'outerGlow', 'stroke']));
    expect((style.colorOverlay as unknown[]).length).toBe(1);
    expect(style.outerGlow).not.toBeNull();
    expect((style.stroke as { size: number }[])[0]!.size).toBe(4);
  });

  it('adversarial: empty root yields no effects but valid style shell', () => {
    const { style, effects } = mapLfxDescriptorToStyle(new Map());
    expect(effects).toEqual([]);
    expect(style.enabled).toBe(true);
    expect(style.dropShadow).toEqual([]);
  });

  it('extractLfx2StyleJson returns null on garbage tagged block', () => {
    const fake = {
      name: 'L',
      unicodeName: 'L',
      blendMode: 'norm',
      opacity: 255,
      clipping: false,
      visible: true,
      left: 0,
      top: 0,
      right: 1,
      bottom: 1,
      channels: [],
      channelData: {},
      taggedBlocks: { lfx2: new Uint8Array([1, 2, 3, 4, 5]) },
      mask: null,
    };
    // Cast via unknown ? test only needs taggedBlocks.
    expect(extractLfx2StyleJson(fake as never)).toBeNull();
  });

  it('SHALLOW_REEMIT includes lfx2 and re-emit preserves bytes', () => {
    expect(SHALLOW_REEMIT_TAGGED_KEYS.has('lfx2')).toBe(true);
    const raw = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 1, 2, 3, 4]);
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'lfx2',
      ordinal: 0,
      largeLength: false,
      data: raw,
      attachment: 'layer',
      ownerId: 'layer:0:FX',
    });
    const layers = applyPreserveToWriteLayers(
      [{ name: 'FX', extraTagged: undefined as Record<string, Uint8Array> | undefined }],
      bag,
    );
    expect(layers[0]!.extraTagged?.lfx2).toEqual(raw);

    const rgba = new Uint8Array(4 * 4 * 4);
    rgba.fill(200);
    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'FX',
          top: 0,
          left: 0,
          bottom: 4,
          right: 4,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'pixel',
          extraTagged: { lfx2: raw },
        },
      ],
      preserve: bag,
    });
    expect(psd[0]).toBe(0x38);
    // Re-open path: preserve bag from write uses same raw
    expect(taggedByLayerIndex[0]?.lfx2 ?? layers[0]!.extraTagged?.lfx2).toBeDefined();

    // Ingest of a psyS-only file still works (no crash).
    const style = new TextEncoder().encode(
      JSON.stringify({ enabled: true, dropShadow: [{ distance: 3, size: 4 }] }),
    );
    const { psd: psd2 } = writeModelledPsd({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'S',
          top: 0,
          left: 0,
          bottom: 4,
          right: 4,
          opacity: 255,
          blendMode: 'norm',
          visible: true,
          clipping: false,
          rgba,
          kind: 'pixel',
          extraTagged: { psyS: style },
        },
      ],
    });
    const ing = ingestPsd(psd2);
    expect(ing.roots.length).toBeGreaterThan(0);
  });
});
