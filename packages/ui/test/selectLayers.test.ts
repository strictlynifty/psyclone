import { describe, expect, it } from 'vitest';

import {
  collectSelectableLayerIds,
  findLayersByName,
  moveTargetLayerIds,
  rangeSelectLayerIds,
} from '../src/layers/selectLayers.js';

describe('selectLayers', () => {
  const layers = {
    a: { id: 'a', kind: 'pixel', name: 'Sky' },
    b: { id: 'b', kind: 'pixel', name: 'Paint' },
    g: { id: 'g', kind: 'group', name: 'Group 1', children: ['c'] },
    c: { id: 'c', kind: 'type', name: 'Title' },
  } as const;

  const order = ['a', 'b', 'c'] as const;

  it('collects non-group roots and one-level group children', () => {
    expect(collectSelectableLayerIds(['a', 'b', 'g'], layers)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('findLayersByName is case-insensitive substring', () => {
    expect(findLayersByName(['a', 'b', 'g'], layers, 'pai')).toEqual(['b']);
    expect(findLayersByName(['a', 'b', 'g'], layers, 'TITLE')).toEqual(['c']);
    expect(findLayersByName(['a', 'b', 'g'], layers, '')).toEqual([]);
  });

  it('rangeSelectLayerIds spans inclusive ordered range', () => {
    expect(rangeSelectLayerIds(order, 'a', 'c')).toEqual(['a', 'b', 'c']);
    expect(rangeSelectLayerIds(order, 'c', 'a')).toEqual(['a', 'b', 'c']);
    expect(rangeSelectLayerIds(order, 'b', 'b')).toEqual(['b']);
    expect(rangeSelectLayerIds(order, null, 'b')).toEqual(['b']);
  });

  it('rangeSelectLayerIds additive unions without dupes', () => {
    expect(rangeSelectLayerIds(order, 'a', 'b', ['c'], true)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('moveTargetLayerIds expands multi-select when primary is included', () => {
    expect(moveTargetLayerIds('b', ['a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(moveTargetLayerIds('b', ['a', 'c'])).toEqual(['b']);
    expect(moveTargetLayerIds('a', ['a'])).toEqual(['a']);
  });
});
