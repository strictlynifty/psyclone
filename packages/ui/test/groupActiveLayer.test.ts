import { describe, expect, it } from 'vitest';

import {
  addPixelLayer,
  bringActiveToFront,
  groupActiveLayer,
  newDocumentMirror,
  parseDimensionPair,
  renameLayer,
  sendActiveToBack,
  setLayerColorLabel,
  setLayerLocked,
  showAllLayers,
  soloLayerVisibility,
  ungroupActiveLayer,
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

  it('ungroups and lifts children', () => {
    let d = newDocumentMirror(64, 64, 't');
    d = addPixelLayer(d, 'Paint', '#f00');
    const paintId = d.activeLayerId!;
    d = groupActiveLayer(d, 'Stack');
    const gid = d.activeLayerId!;
    d = ungroupActiveLayer(d);
    expect(d.layers[gid]).toBeUndefined();
    expect(d.layers[paintId]!.parent).toBeNull();
    expect(d.roots).toContain(paintId);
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

  it('lock and colour label', () => {
    let d = newDocumentMirror(32, 32, 't');
    d = addPixelLayer(d, 'A', '#0f0');
    const id = d.activeLayerId!;
    d = setLayerLocked(d, id, true);
    expect(d.layers[id]!.locked).toBe(true);
    d = setLayerColorLabel(d, id, 3);
    expect(d.layers[id]!.colorLabel).toBe(3);
    d = setLayerColorLabel(d, id, 99);
    expect(d.layers[id]!.colorLabel).toBe(7);
  });

  it('solo and show all', () => {
    let d = newDocumentMirror(32, 32, 't');
    d = addPixelLayer(d, 'A', '#f00');
    const a = d.activeLayerId!;
    d = addPixelLayer(d, 'B', '#0f0');
    const b = d.activeLayerId!;
    d = soloLayerVisibility(d, b);
    expect(d.layers[b]!.visible).toBe(true);
    expect(d.layers[a]!.visible).toBe(false);
    d = showAllLayers(d);
    expect(d.layers[a]!.visible).toBe(true);
    expect(d.layers[b]!.visible).toBe(true);
  });

  it('bring to front / send to back', () => {
    let d = newDocumentMirror(32, 32, 't');
    d = addPixelLayer(d, 'A', '#f00');
    const a = d.activeLayerId!;
    d = addPixelLayer(d, 'B', '#0f0');
    const b = d.activeLayerId!;
    // B is top (last root). Send B back.
    d = sendActiveToBack(d);
    expect(d.roots[0]).toBe(b);
    d = { ...d, activeLayerId: a };
    d = bringActiveToFront(d);
    expect(d.roots[d.roots.length - 1]).toBe(a);
  });

  it('parseDimensionPair', () => {
    expect(parseDimensionPair('800x600')).toEqual({ width: 800, height: 600 });
    expect(parseDimensionPair('1024 × 768')).toEqual({
      width: 1024,
      height: 768,
    });
    expect(parseDimensionPair('nope')).toBeNull();
    expect(parseDimensionPair('0x10')).toBeNull();
  });
});
