import { describe, expect, it } from 'vitest';

import {
  bagFromTier3Other,
  emptyPreserveBag,
  countOpaque,
  pushBlock,
  writeModelledPsd,
  applyPreserveToWriteLayers,
} from '../src/index.js';

describe('preserve ingest/write P4-01', () => {
  it('applyPreserveToWriteLayers merges opaque keys by layer index', () => {
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'zzzz',
      ordinal: 0,
      largeLength: false,
      data: new Uint8Array([9, 9]),
      attachment: 'layer',
      ownerId: 'layer:0:BG',
    });
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'cust',
      ordinal: 1,
      largeLength: false,
      data: new Uint8Array([1]),
      attachment: 'layer',
      ownerId: 'layer:1:FX',
    });
    const layers = applyPreserveToWriteLayers(
      [
        { name: 'BG', extraTagged: { SoCo: new Uint8Array([0]) } },
        { name: 'FX' },
      ],
      bag,
    );
    expect(layers[0]!.extraTagged?.zzzz).toEqual(new Uint8Array([9, 9]));
    expect(layers[0]!.extraTagged?.SoCo).toEqual(new Uint8Array([0]));
    expect(layers[1]!.extraTagged?.cust).toEqual(new Uint8Array([1]));
  });

  it('preserves ordinal order of opaque keys on re-emit', () => {
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'aaaA',
      ordinal: 2,
      largeLength: false,
      data: new Uint8Array([2]),
      attachment: 'layer',
      ownerId: 'layer:0:L',
    });
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'bbbB',
      ordinal: 0,
      largeLength: false,
      data: new Uint8Array([0]),
      attachment: 'layer',
      ownerId: 'layer:0:L',
    });
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'cccC',
      ordinal: 1,
      largeLength: false,
      data: new Uint8Array([1]),
      attachment: 'layer',
      ownerId: 'layer:0:L',
    });
    const layers = applyPreserveToWriteLayers([{ name: 'L' }], bag);
    const keys = Object.keys(layers[0]!.extraTagged ?? {});
    // applyPreserve sorts by ordinal before merge — lowest ordinal first.
    expect(keys[0]).toBe('bbbB');
    expect(keys[1]).toBe('cccC');
    expect(keys[2]).toBe('aaaA');
  });

  it('writeModelledPsd accepts preserve bag', () => {
    const rgba = new Uint8Array(4 * 4 * 4);
    rgba.fill(255);
    let bag = emptyPreserveBag();
    bag = bagFromTier3Other({ zzzz: new Uint8Array([7, 7, 7]) }, 'layer:0:Red', bag);
    expect(countOpaque(bag)).toBe(1);
    const { psd, taggedByLayerIndex } = writeModelledPsd({
      width: 4,
      height: 4,
      layers: [
        {
          name: 'Red',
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
        },
      ],
      preserve: bag,
    });
    expect(psd[0]).toBe(0x38);
    expect(taggedByLayerIndex[0]?.zzzz).toBeDefined();
  });
});
