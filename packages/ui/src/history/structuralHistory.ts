/**
 * Structural undo history — handoff item 2.
 *
 * The core's `PAINT_UNDO` stack packages the paint host but **not** the UI
 * document mirror. Layer-structure operations (Add / Delete / Duplicate /
 * Merge Down / Flatten / Reorder / Layer Style) mutate the mirror alongside
 * the paint host, so a plain `UndoPaint` restores pixels but leaves the Layers
 * panel claiming the post-op structure. The symptom is
 * "Undo · paint only (layer structure / blend modes kept)".
 *
 * This module keeps a parallel UI-side stack of mirror snapshots, keyed by the
 * core's `undoDepth` **before** the structural op ran. The core still pushes
 * its own paint snapshot for every structural op (see the wasm shell handlers
 * — `SetPaintLayerStyle`, `EnsurePaintLayer`, `RemovePaintLayer`,
 * `DuplicatePaintLayer`, `FlattenPaintVisible`, `ReorderPaintLayer`), so the
 * two stacks stay aligned 1:1 with the subset of `PAINT_UNDO` entries that
 * came from structural commands.
 *
 * On Undo: after `coreUndoPaint` succeeds, the UI checks whether the entry
 * now at the top of `PAINT_UNDO` was pushed by a structural op (by comparing
 * depths). If yes, pop the mirror snapshot, swap it in, and remember the
 * current (post-op) mirror on the redo stack. If no, this was a pure paint
 * undo and the mirror stays put.
 *
 * Non-structural paint ops (strokes, filters, fills, …) never touch this
 * module — their mirrors are identical to the live one.
 */

import type { DocumentMirror } from '@psyclone/ui-state';

import { onCoreHistoryReset } from './coreHistoryReset.js';

interface Entry {
  /**
   * Value of the core's `PAINT_UNDO` depth **before** the structural op ran
   * (i.e. before the op's `push_paint_undo`). After the op, the core depth is
   * `undoDepthBefore + 1`; after an Undo it drops back to `undoDepthBefore`.
   */
  readonly undoDepthBefore: number;
  /** Mirror snapshot to restore on Undo (pre-op) or Redo (post-op). */
  readonly mirror: DocumentMirror;
  /** Human label, for diagnostics. */
  readonly label: string;
}

const MAX_ENTRIES = 200;
const undoStack: Entry[] = [];
const redoStack: Entry[] = [];

/** Push a pre-op mirror snapshot. Call this **before** submitting the structural batch. */
export function pushStructural(
  undoDepthBefore: number,
  mirror: DocumentMirror,
  label: string,
): void {
  undoStack.push({ undoDepthBefore, mirror, label });
  if (undoStack.length > MAX_ENTRIES) undoStack.shift();
  // A fresh forward op invalidates any previously undone structural entries,
  // matching the core's `push_paint_undo` behaviour (it clears `PAINT_REDO`).
  redoStack.length = 0;
}

/**
 * Called after a successful `coreUndoPaint`. If the entry just popped off
 * `PAINT_UNDO` was a structural op, the current `undoDepth` matches our top
 * entry's `undoDepthBefore` — swap the mirror and move the entry to the redo
 * stack with the **post-op** mirror so Redo can bring it back.
 */
export function onUndo(
  currentUndoDepth: number,
  currentMirror: DocumentMirror,
): DocumentMirror | null {
  const top = undoStack[undoStack.length - 1];
  if (!top) return null;
  if (top.undoDepthBefore !== currentUndoDepth) return null;
  undoStack.pop();
  redoStack.push({
    undoDepthBefore: top.undoDepthBefore,
    mirror: currentMirror,
    label: top.label,
  });
  if (redoStack.length > MAX_ENTRIES) redoStack.shift();
  return top.mirror;
}

/**
 * Called after a successful `coreRedoPaint`. If the entry just re-pushed to
 * `PAINT_UNDO` was a structural op, the current `undoDepth` is
 * `undoDepthBefore + 1`; swap the mirror back to the post-op snapshot and
 * move the entry to the undo stack with the current (pre-op) mirror.
 */
export function onRedo(
  currentUndoDepth: number,
  currentMirror: DocumentMirror,
): DocumentMirror | null {
  const top = redoStack[redoStack.length - 1];
  if (!top) return null;
  if (top.undoDepthBefore + 1 !== currentUndoDepth) return null;
  redoStack.pop();
  undoStack.push({
    undoDepthBefore: top.undoDepthBefore,
    mirror: currentMirror,
    label: top.label,
  });
  if (undoStack.length > MAX_ENTRIES) undoStack.shift();
  return top.mirror;
}

/** Drop all snapshots. Called on new document / open / import. */
export function clearStructuralHistory(): void {
  undoStack.length = 0;
  redoStack.length = 0;
}

// Core ResetPaintWorkspace / ImportPsy drop PAINT_UNDO; drop the mirror history with it.
onCoreHistoryReset(clearStructuralHistory);

/** Diagnostics: depth of each stack (tests, HUD). */
export function structuralHistoryDepth(): {
  readonly undo: number;
  readonly redo: number;
} {
  return { undo: undoStack.length, redo: redoStack.length };
}

/**
 * Wrap a structural op so the pre-op mirror is snapped into the undo stack
 * when the op succeeds and the core actually pushed a `PAINT_UNDO` entry.
 *
 * `beforeMirror` is captured by the caller before any local mirror mutation
 * (e.g. `run().bringActiveToFront()`), so the restore on Undo is faithful
 * even when the UI updates its mirror ahead of the core submit. The depth
 * comparison ensures orphan entries aren't left in the stack when the core
 * rejects the command (no snapshot pushed → nothing to pair with).
 */
export async function withStructuralSnapshot(
  label: string,
  beforeMirror: DocumentMirror,
  op: () => Promise<boolean>,
): Promise<boolean> {
  const { corePaintUndoInfo } = await import('../viewport/corePaint.js');
  const before = await corePaintUndoInfo();
  const ok = await op();
  if (!ok) return false;
  const after = await corePaintUndoInfo();
  if (!before || !after) return true;
  if (after.undoDepth > before.undoDepth) {
    pushStructural(before.undoDepth, beforeMirror, label);
  }
  return true;
}
