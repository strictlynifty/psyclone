import { describe, expect, it } from 'vitest';

import {
  addPixelLayer,
  groupActiveLayer,
  newDocumentMirror,
  renameLayer,
} from '@psyclone/ui-state';

describe('groupActiveLayer + renameLayer P3', () => {
  it('nests active pixel under a new group', () => {
    let d = newDocumentMirror(64, 64, 't');
    d = addPixelLayer(d, 'Paint', '#f00');
    const paintId = d.activeLayerId!;
    d = groupActiveLayer(d, 'Stack');
    const gid = d.activeLayerId!;
    expect(d.layers[gid]!.kind).toBe('group');
    expect(d.layers[gid]!.children).toContain(paintId);
    expect(d.layers[paintId]!.parent).toBe(gid);
    expect(d.roots).toContain(gid);
    expect(d.roots).not.toContain(paintId);
  });

  it('renames layer', () => {
    let d = newDocumentMirror(32, 32, 't');
    d = addPixelLayer(d, 'A', '#0f0');
    const id = d.activeLayerId!;
    d = renameLayer(d, id, 'B');
    expect(d.layers[id]!.name).toBe('B');
  });

  it('rename no-ops on empty name', () => {
    let d = newDocumentMirror(32, 32, 't');
    d = addPixelLayer(d, 'A', '#0f0');
    const id = d.activeLayerId!;
    const rev = d.revision;
    d = renameLayer(d, id, '   ');
    expect(d.revision).toBe(rev);
  });
});
