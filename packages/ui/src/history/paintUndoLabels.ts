/**
 * Client-side labels for paint-host undo stack — **History panel polish**.
 * Wasm stack has no labels; we mirror push/pop depth client-side.
 * Not React state (module singleton). Cleared on Purge / document identity.
 */

export const PAINT_UNDO_LABELS_CHANGED = 'psy:paint-undo-labels';

const undoLabels: string[] = [];
const redoLabels: string[] = [];

function emit(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PAINT_UNDO_LABELS_CHANGED));
}

/** Call when a paint mutation is about to be pushed (before command). */
export function notePaintUndoLabel(label: string): void {
  const L = (label || 'Edit').trim().slice(0, 64) || 'Edit';
  undoLabels.push(L);
  redoLabels.length = 0;
  emit();
}

/** Call after successful UndoPaint. */
export function notePaintUndo(): void {
  const L = undoLabels.pop();
  if (L !== undefined) redoLabels.push(L);
  emit();
}

/** Call after successful RedoPaint. */
export function notePaintRedo(): void {
  const L = redoLabels.pop();
  if (L !== undefined) undoLabels.push(L);
  emit();
}

/** Sync length to core depths (trim/pad if host drifted). */
export function syncPaintUndoDepths(undoDepth: number, redoDepth: number): void {
  while (undoLabels.length > undoDepth) undoLabels.shift();
  while (undoLabels.length < undoDepth) undoLabels.unshift('Edit');
  while (redoLabels.length > redoDepth) redoLabels.shift();
  while (redoLabels.length < redoDepth) redoLabels.unshift('Edit');
  emit();
}

export function clearPaintUndoLabels(): void {
  undoLabels.length = 0;
  redoLabels.length = 0;
  emit();
}

export function listPaintUndoLabels(): readonly string[] {
  return undoLabels.slice();
}

export function listPaintRedoLabels(): readonly string[] {
  return redoLabels.slice();
}

export function paintUndoLabelCount(): number {
  return undoLabels.length;
}
