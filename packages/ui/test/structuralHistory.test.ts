/**
 * Structural undo history — handoff item 2.
 *
 * The module keeps a parallel UI stack of mirror snapshots keyed by the core's
 * `PAINT_UNDO` depth before the structural op ran. These tests simulate what
 * the Undo / Redo path in `registerAll.ts` does after a successful
 * `coreUndoPaint` / `coreRedoPaint`, with the paint host's `undoDepth` moving
 * up and down by 1 for every paint snapshot.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { DocumentMirror } from '@psyclone/ui-state';

import {
  clearStructuralHistory,
  onRedo,
  onUndo,
  pushStructural,
  structuralHistoryDepth,
} from '../src/history/structuralHistory.js';

function mirror(tag: string, layers: readonly string[] = []): DocumentMirror {
  return {
    documentId: 'doc-1',
    title: tag,
    width: 32,
    height: 32,
    roots: layers,
    layers: Object.fromEntries(
      layers.map((id, i) => [
        id,
        {
          id,
          name: `${tag}-${i}`,
          visible: true,
          locked: false,
          kind: 'pixel' as const,
          opacity: 255,
          blendMode: 'norm',
          clipping: false,
          parent: null,
          colorLabel: 0,
          previewColor: '#000000',
        },
      ]),
    ),
    activeLayerId: layers[0] ?? null,
    revision: 1,
    dirty: false,
  };
}

describe('structuralHistory', () => {
  beforeEach(() => {
    clearStructuralHistory();
  });

  it('restores pre-op mirror when undo depth matches', () => {
    const before = mirror('before', ['L-1']);
    const after = mirror('after', ['L-1', 'L-2']);
    // Core PAINT_UNDO had depth 0, op pushed → depth 1.
    pushStructural(0, before, 'New Layer');
    const restored = onUndo(0, after);
    expect(restored).toEqual(before);
    expect(structuralHistoryDepth()).toEqual({ undo: 0, redo: 1 });
  });

  it('ignores paint-only undos (depth does not match)', () => {
    const before = mirror('before', ['L-1']);
    const after = mirror('after', ['L-1', 'L-2']);
    pushStructural(5, before, 'New Layer');
    // Simulate a pure paint undo first — PAINT_UNDO dropped from 7 to 6.
    const restored = onUndo(6, after);
    expect(restored).toBeNull();
    expect(structuralHistoryDepth()).toEqual({ undo: 1, redo: 0 });
  });

  it('redo restores post-op mirror and moves the entry back to undo', () => {
    const before = mirror('before', ['L-1']);
    const after = mirror('after', ['L-1', 'L-2']);
    pushStructural(2, before, 'Duplicate Layer');
    expect(onUndo(2, after)).toEqual(before);
    // Current mirror now `before`; core Redo brings PAINT_UNDO back up to 3.
    const restored = onRedo(3, before);
    expect(restored).toEqual(after);
    expect(structuralHistoryDepth()).toEqual({ undo: 1, redo: 0 });
  });

  it('a new structural op clears the redo stack', () => {
    const a = mirror('a', ['L-1']);
    const b = mirror('b', ['L-1', 'L-2']);
    pushStructural(0, a, 'A');
    onUndo(0, b);
    expect(structuralHistoryDepth()).toEqual({ undo: 0, redo: 1 });
    pushStructural(0, a, 'C');
    expect(structuralHistoryDepth()).toEqual({ undo: 1, redo: 0 });
  });

  it('clearStructuralHistory wipes both stacks', () => {
    pushStructural(0, mirror('x'), 'X');
    pushStructural(1, mirror('y'), 'Y');
    clearStructuralHistory();
    expect(structuralHistoryDepth()).toEqual({ undo: 0, redo: 0 });
  });

  it('handles stacked structural ops with intervening paint undos', () => {
    const start = mirror('start', ['L-1']);
    const afterAdd = mirror('after-add', ['L-1', 'L-2']);
    const afterStyle = mirror('after-style', ['L-1', 'L-2']);
    // Op A (Add Layer) at depth 0 → 1.
    pushStructural(0, start, 'New Layer');
    // Paint op (e.g. stroke) at depth 1 → 2 (no structural push).
    // Op B (Layer Style) at depth 2 → 3.
    pushStructural(2, afterAdd, 'Layer Style');

    // Undo order: style → paint → add.
    // 1. Undo Style: paint host depth 3 → 2. Should match top (depth 2).
    expect(onUndo(2, afterStyle)).toEqual(afterAdd);
    // 2. Undo Paint: paint host depth 2 → 1. Shouldn't match (top is depth 0 after Style popped).
    expect(onUndo(1, afterAdd)).toBeNull();
    // 3. Undo Add: paint host depth 1 → 0. Matches top (depth 0).
    expect(onUndo(0, afterAdd)).toEqual(start);
    expect(structuralHistoryDepth()).toEqual({ undo: 0, redo: 2 });
  });
});
