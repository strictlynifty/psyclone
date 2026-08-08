import { describe, expect, it } from 'vitest';

import {
  clearPaintUndoLabels,
  listPaintRedoLabels,
  listPaintUndoLabels,
  notePaintRedo,
  notePaintUndo,
  notePaintUndoLabel,
  syncPaintUndoDepths,
} from '../src/history/paintUndoLabels.js';

describe('paintUndoLabels', () => {
  it('push clears redo', () => {
    clearPaintUndoLabels();
    notePaintUndoLabel('Stroke');
    notePaintUndoLabel('Fill');
    notePaintUndo();
    expect(listPaintUndoLabels()).toEqual(['Stroke']);
    expect(listPaintRedoLabels()).toEqual(['Fill']);
    notePaintUndoLabel('Blur');
    expect(listPaintRedoLabels()).toEqual([]);
    expect(listPaintUndoLabels()).toEqual(['Stroke', 'Blur']);
  });

  it('redo restores', () => {
    clearPaintUndoLabels();
    notePaintUndoLabel('A');
    notePaintUndoLabel('B');
    notePaintUndo();
    notePaintRedo();
    expect(listPaintUndoLabels()).toEqual(['A', 'B']);
  });

  it('sync trims/pads', () => {
    clearPaintUndoLabels();
    notePaintUndoLabel('X');
    notePaintUndoLabel('Y');
    notePaintUndoLabel('Z');
    syncPaintUndoDepths(1, 0);
    expect(listPaintUndoLabels()).toEqual(['Z']);
    syncPaintUndoDepths(3, 0);
    expect(listPaintUndoLabels()).toHaveLength(3);
  });
});
