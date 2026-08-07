import { describe, expect, it, beforeEach } from 'vitest';

import {
  emptyPreserveBag,
  pushBlock,
  countOpaque,
} from '@psyclone/psd-ts';
import {
  clearSessionPreserve,
  getSessionPreserveCount,
  remapPreserveToLayer0,
  setSessionPreserve,
  sessionPreserveStatusLine,
} from '../src/preserve/sessionPreserve.js';

describe('sessionPreserve P4-01', () => {
  beforeEach(() => {
    clearSessionPreserve();
  });

  it('stores and clears bag', () => {
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'zzzz',
      ordinal: 0,
      largeLength: false,
      data: new Uint8Array([1]),
      attachment: 'layer',
      ownerId: 'layer:2:Foo',
    });
    setSessionPreserve(bag, 'test.psd');
    expect(getSessionPreserveCount()).toBe(1);
    expect(sessionPreserveStatusLine()).toContain('1 opaque');
    clearSessionPreserve();
    expect(getSessionPreserveCount()).toBe(0);
  });

  it('remaps owners to layer 0 for composite export', () => {
    let bag = emptyPreserveBag();
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'aaaa',
      ordinal: 0,
      largeLength: false,
      data: new Uint8Array([2]),
      attachment: 'layer',
      ownerId: 'layer:5:Deep',
    });
    bag = pushBlock(bag, {
      signature: '8BIM',
      key: 'bbbb',
      ordinal: 1,
      largeLength: false,
      data: new Uint8Array([3]),
      attachment: 'layer',
      ownerId: 'layer:1:Other',
    });
    const remapped = remapPreserveToLayer0(bag, 'Background');
    expect(countOpaque(remapped)).toBe(2);
    expect(remapped.blocks.every((b) => b.ownerId === 'layer:0:Background')).toBe(
      true,
    );
  });
});
