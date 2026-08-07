/**
 * Type tool — **P3-17**, caret / selection / IME scaffold.
 * Core owns shaping; React holds no glyph bitmaps.
 */

export type TypeToolMode = "point" | "paragraph" | "typeMask" | "vertical";

export interface TypeCaret {
  /** UTF-16 offset in the active text stream. */
  offset: number;
  preferNext: boolean;
}

export interface TypeSelectionRange {
  start: number;
  end: number;
}

export interface TypeToolState {
  mode: TypeToolMode;
  activeLayerId: string | null;
  caret: TypeCaret;
  selection: TypeSelectionRange | null;
  /** Composing IME string (not yet committed). */
  imeComposing: string | null;
  editing: boolean;
}

export const DEFAULT_TYPE_STATE: TypeToolState = {
  mode: "point",
  activeLayerId: null,
  caret: { offset: 0, preferNext: false },
  selection: null,
  imeComposing: null,
  editing: false,
};

export function collapseSelectionToCaret(state: TypeToolState): TypeToolState {
  if (!state.selection) return state;
  const offset = state.selection.end;
  return {
    ...state,
    caret: { offset, preferNext: false },
    selection: null,
  };
}

export function selectAll(state: TypeToolState, textLength: number): TypeToolState {
  return {
    ...state,
    selection: { start: 0, end: textLength },
    caret: { offset: textLength, preferNext: false },
  };
}

/** Apply a committed text insert at caret/selection (returns new text + state). */
export function insertText(
  text: string,
  state: TypeToolState,
  insert: string,
): { text: string; state: TypeToolState } {
  const start = state.selection?.start ?? state.caret.offset;
  const end = state.selection?.end ?? state.caret.offset;
  const next = text.slice(0, start) + insert + text.slice(end);
  const offset = start + insert.length;
  return {
    text: next,
    state: {
      ...state,
      caret: { offset, preferNext: false },
      selection: null,
      imeComposing: null,
    },
  };
}