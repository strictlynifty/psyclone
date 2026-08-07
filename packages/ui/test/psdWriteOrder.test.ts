import { describe, expect, it } from 'vitest';

import type { DocumentMirror, MirrorLayer } from '@psyclone/ui-state';

import {
  flattenMirrorToPsdWriteOrder,
  pixelIdsFromWriteOrder,
} from '../src/export/psdWriteOrder.js';

function layer(
  partial: Partial<MirrorLayer> & Pick<MirrorLayer, 'id' | 'name' | 'kind'>,
): MirrorLayer {
  return {
    visible: true,
    locked: false,
    opacity: 255,
    blendMode: 'norm',
    clipping: false,
    parent: null,
    colorLabel: 0,
    ...partial,
  };
}

describe('psdWriteOrder groups P2-32', () => {
  it('emits divider, child, open-folder for a nested group', () => {
    const layers: Record<string, MirrorLayer> = {
      bg: layer({ id: 'bg', name: 'Bg', kind: 'pixel' }),
      g1: layer({
        id: 'g1',
        name: 'Folder',
        kind: 'group',
        blendMode: 'pass',
        children: ['child'],
      }),
      child: layer({
        id: 'child',
        name: 'Child',
        kind: 'pixel',
        parent: 'g1',
        blendMode: 'mul ',
        opacity: 200,
      }),
    };
    const doc: DocumentMirror = {
      documentId: 'd',
      title: 't',
      width: 8,
      height: 8,
      roots: ['bg', 'g1'],
      layers,
      activeLayerId: 'child',
      revision: 1,
      dirty: false,
    };
    const order = flattenMirrorToPsdWriteOrder(doc);
    expect(order.map((e) => e.kind)).toEqual([
      'pixel',
      'groupMarker',
      'pixel',
      'groupMarker',
    ]);
    expect(order[0]).toMatchObject({ kind: 'pixel', name: 'Bg' });
    expect(order[1]).toMatchObject({ kind: 'groupMarker', sectionDivider: 3 });
    expect(order[2]).toMatchObject({ kind: 'pixel', name: 'Child', opacity: 200 });
    expect(order[3]).toMatchObject({
      kind: 'groupMarker',
      sectionDivider: 1,
      name: 'Folder',
    });
    expect(pixelIdsFromWriteOrder(order)).toEqual(['bg', 'child']);
  });
});
