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

function clampOffset(offset: number, textLength: number): number {
  return Math.max(0, Math.min(textLength, offset));
}

function normalizedRange(
  a: number,
  b: number,
  textLength: number,
): TypeSelectionRange {
  const s = clampOffset(Math.min(a, b), textLength);
  const e = clampOffset(Math.max(a, b), textLength);
  return { start: s, end: e };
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

/**
 * Delete one extended grapheme cluster (or UTF-16 surrogate pair) backward
 * from `offset` (**P3-17** emoji/CJK edit honesty).
 */
export function deleteGraphemeBackward(
  text: string,
  offset: number,
): { text: string; offset: number } {
  const o = clampOffset(offset, text.length);
  if (o <= 0) return { text, offset: 0 };
  const before = text.slice(0, o);
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const segs = [
        ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
          before,
        ),
      ];
      const last = segs[segs.length - 1];
      if (last) {
        const start = last.index;
        return {
          text: text.slice(0, start) + text.slice(o),
          offset: start,
        };
      }
    } catch {
      /* fall through */
    }
  }
  // Surrogate-pair fallback when Segmenter unavailable.
  let start = o - 1;
  if (start > 0) {
    const c = text.charCodeAt(start);
    if (c >= 0xdc00 && c <= 0xdfff) {
      const prev = text.charCodeAt(start - 1);
      if (prev >= 0xd800 && prev <= 0xdbff) start -= 1;
    }
  }
  return { text: text.slice(0, start) + text.slice(o), offset: start };
}

/** Delete one grapheme cluster forward from `offset`. */
export function deleteGraphemeForward(
  text: string,
  offset: number,
): { text: string; offset: number } {
  const o = clampOffset(offset, text.length);
  if (o >= text.length) return { text, offset: o };
  const after = text.slice(o);
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const first = [
        ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
          after,
        ),
      ][0];
      if (first) {
        const end = o + first.segment.length;
        return { text: text.slice(0, o) + text.slice(end), offset: o };
      }
    } catch {
      /* fall through */
    }
  }
  let end = o + 1;
  const c = text.charCodeAt(o);
  if (c >= 0xd800 && c <= 0xdbff && end < text.length) {
    const next = text.charCodeAt(end);
    if (next >= 0xdc00 && next <= 0xdfff) end += 1;
  }
  return { text: text.slice(0, o) + text.slice(end), offset: o };
}

/** Delete backward (Backspace) or forward (Delete) — one grapheme. */
export function deleteText(
  text: string,
  state: TypeToolState,
  direction: 'backward' | 'forward',
): { text: string; state: TypeToolState } {
  if (state.selection && state.selection.start !== state.selection.end) {
    return insertText(text, state, '');
  }
  const o = clampOffset(state.caret.offset, text.length);
  if (direction === 'backward') {
    const r = deleteGraphemeBackward(text, o);
    return {
      text: r.text,
      state: {
        ...state,
        caret: { offset: r.offset, preferNext: false },
        selection: null,
        imeComposing: null,
      },
    };
  }
  const r = deleteGraphemeForward(text, o);
  return {
    text: r.text,
    state: {
      ...state,
      caret: { offset: r.offset, preferNext: false },
      selection: null,
      imeComposing: null,
    },
  };
}

/**
 * Move caret by one extended grapheme cluster (**P3-17** emoji/CJK).
 * @param dir −1 backward, +1 forward
 */
export function moveCaretGrapheme(
  text: string,
  offset: number,
  dir: -1 | 1,
): number {
  const o = clampOffset(offset, text.length);
  if (dir < 0) {
    if (o <= 0) return 0;
    const before = text.slice(0, o);
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      try {
        const segs = [
          ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
            before,
          ),
        ];
        const last = segs[segs.length - 1];
        if (last) return last.index;
      } catch {
        /* fall through */
      }
    }
    let start = o - 1;
    if (start > 0) {
      const c = text.charCodeAt(start);
      if (c >= 0xdc00 && c <= 0xdfff) {
        const prev = text.charCodeAt(start - 1);
        if (prev >= 0xd800 && prev <= 0xdbff) start -= 1;
      }
    }
    return start;
  }
  if (o >= text.length) return text.length;
  const after = text.slice(o);
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    try {
      const first = [
        ...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
          after,
        ),
      ][0];
      if (first) return o + first.segment.length;
    } catch {
      /* fall through */
    }
  }
  let end = o + 1;
  const c = text.charCodeAt(o);
  if (c >= 0xd800 && c <= 0xdbff && end < text.length) {
    const next = text.charCodeAt(end);
    if (next >= 0xdc00 && next <= 0xdfff) end += 1;
  }
  return end;
}

/** Move caret by delta code units; optionally extend selection (Shift). */
export function moveCaret(
  text: string,
  state: TypeToolState,
  delta: number,
  extend: boolean,
): TypeToolState {
  const len = text.length;
  const anchor = state.selection
    ? state.selection.start === state.caret.offset
      ? state.selection.end
      : state.selection.start
    : state.caret.offset;
  const nextOff = clampOffset(state.caret.offset + delta, len);
  if (!extend) {
    return {
      ...state,
      caret: { offset: nextOff, preferNext: false },
      selection: null,
    };
  }
  const range = normalizedRange(anchor, nextOff, len);
  return {
    ...state,
    caret: { offset: nextOff, preferNext: false },
    selection: range.start === range.end ? null : range,
  };
}

/** Begin IME composition at caret (replaces selection). */
export function beginIme(
  state: TypeToolState,
  composing: string,
): TypeToolState {
  return {
    ...state,
    editing: true,
    imeComposing: composing,
  };
}

/** Update IME composition string. */
export function updateIme(
  state: TypeToolState,
  composing: string,
): TypeToolState {
  return { ...state, imeComposing: composing };
}

/** Commit IME composition into text. */
export function commitIme(
  text: string,
  state: TypeToolState,
): { text: string; state: TypeToolState } {
  const insert = state.imeComposing ?? '';
  if (!insert) {
    return { text, state: { ...state, imeComposing: null } };
  }
  return insertText(text, { ...state, imeComposing: null }, insert);
}

/** Cancel IME without inserting. */
export function cancelIme(state: TypeToolState): TypeToolState {
  return { ...state, imeComposing: null };
}

/**
 * Display string for on-canvas preview: committed text with composition
 * overlaid at caret/selection (does not mutate committed text).
 */
export function previewTextWithIme(text: string, state: TypeToolState): string {
  const composing = state.imeComposing;
  if (!composing) return text;
  const start = state.selection?.start ?? state.caret.offset;
  const end = state.selection?.end ?? state.caret.offset;
  return text.slice(0, start) + composing + text.slice(end);
}

/** Word-boundary jump (space/newline separators). */
export function moveCaretByWord(
  text: string,
  state: TypeToolState,
  direction: -1 | 1,
  extend: boolean,
): TypeToolState {
  const len = text.length;
  let o = clampOffset(state.caret.offset, len);
  if (direction < 0) {
    if (o <= 0) return moveCaret(text, state, 0, extend);
    o -= 1;
    while (o > 0 && /\s/.test(text[o]!)) o -= 1;
    while (o > 0 && !/\s/.test(text[o - 1]!)) o -= 1;
  } else {
    if (o >= len) return moveCaret(text, state, 0, extend);
    while (o < len && !/\s/.test(text[o]!)) o += 1;
    while (o < len && /\s/.test(text[o]!)) o += 1;
  }
  const delta = o - state.caret.offset;
  return moveCaret(text, state, delta, extend);
}