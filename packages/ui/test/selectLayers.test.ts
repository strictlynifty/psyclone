import { describe, expect, it } from 'vitest';

import {
  collectSelectableLayerIds,
  findLayersByName,
} from '../src/layers/selectLayers.js';

describe('selectLayers', () => {
  const layers = {
    a: { id: 'a', kind: 'pixel', name: 'Sky' },
    b: { id: 'b', kind: 'pixel', name: 'Paint' },
    g: { id: 'g', kind: 'group', name: 'Group 1', children: ['c'] },
    c: { id: 'c', kind: 'type', name: 'Title' },
  } as const;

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
});
