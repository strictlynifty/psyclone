import { describe, expect, it } from 'vitest';

import type { DocumentMirror } from '@psyclone/ui-state';

import {
  mirrorMatchesHost,
  reconcileMirrorWithHost,
} from '../src/viewport/reconcileMirrorHost.js';

function baseMirror(roots: string[]): DocumentMirror {
  const layers: DocumentMirror['layers'] = {};
  for (const id of roots) {
    layers[id] = {
      id,
      name: `Name-${id}`,
      visible: true,
      locked: false,
      kind: 'pixel',
      opacity: 200,
      blendMode: 'mul ',
      clipping: false,
      parent: null,
      colorLabel: 0,
      previewColor: '#fff',
    };
  }
  return {
    documentId: 'doc-1',
    title: 'T',
    width: 100,
    height: 80,
    roots,
    layers,
    activeLayerId: roots[roots.length - 1] ?? null,
    revision: 1,
    dirty: false,
  };
}

describe('reconcileMirrorWithHost', () => {
  it('mirrorMatchesHost is order-sensitive', () => {
    const m = baseMirror(['a', 'b']);
    expect(mirrorMatchesHost(m, ['a', 'b'])).toBe(true);
    expect(mirrorMatchesHost(m, ['b', 'a'])).toBe(false);
    expect(mirrorMatchesHost(m, ['a'])).toBe(false);
  });

  it('preserves properties when ids match; patches size', () => {
    const m = baseMirror(['a', 'b']);
    const next = reconcileMirrorWithHost(m, {
      width: 200,
      height: 150,
      layerIds: ['a', 'b'],
    });
    expect(next.width).toBe(200);
    expect(next.height).toBe(150);
    expect(next.layers['a']?.blendMode).toBe('mul ');
    expect(next.layers['a']?.name).toBe('Name-a');
    expect(next.revision).toBe(2);
  });

  it('adds host-only layers and drops orphans', () => {
    const m = baseMirror(['a', 'orphan']);
    const next = reconcileMirrorWithHost(m, {
      width: 100,
      height: 80,
      layerIds: ['a', 'new'],
    });
    expect(next.roots).toEqual(['a', 'new']);
    expect(next.layers['a']?.name).toBe('Name-a');
    expect(next.layers['new']?.kind).toBe('pixel');
    expect(next.layers['orphan']).toBeUndefined();
  });

  it('noop identity when match including size', () => {
    const m = baseMirror(['x']);
    const next = reconcileMirrorWithHost(m, {
      width: 100,
      height: 80,
      layerIds: ['x'],
    });
    expect(next).toBe(m);
  });
});
