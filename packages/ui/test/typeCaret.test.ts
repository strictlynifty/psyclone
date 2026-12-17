import { describe, expect, it } from 'vitest';

import {
  beginIme,
  cancelIme,
  commitIme,
  DEFAULT_TYPE_STATE,
  deleteText,
  insertText,
  moveCaret,
  moveCaretByWord,
  moveCaretGrapheme,
  previewTextWithIme,
  selectAll,
  updateIme,
} from '../src/tools/type/index.js';

describe('type caret / IME P3-17', () => {
  it('inserts at caret and advances offset', () => {
    const r = insertText('', DEFAULT_TYPE_STATE, 'Hi');
    expect(r.text).toBe('Hi');
    expect(r.state.caret.offset).toBe(2);
  });

  it('replaces selection on insert', () => {
    const s = selectAll(DEFAULT_TYPE_STATE, 5);
    const r = insertText('Hello', s, 'X');
    expect(r.text).toBe('X');
    expect(r.state.selection).toBeNull();
  });

  it('delete backward and forward', () => {
    const s = { ...DEFAULT_TYPE_STATE, caret: { offset: 3, preferNext: false } };
    let r = deleteText('abcd', s, 'backward');
    expect(r.text).toBe('abd');
    expect(r.state.caret.offset).toBe(2);
    r = deleteText('abcd', { ...s, caret: { offset: 1, preferNext: false } }, 'forward');
    expect(r.text).toBe('acd');
  });

  it('delete backward removes one emoji code point (not half surrogate)', () => {
    // "ab😀c" — grinning face is U+1F600 (surrogate pair in UTF-16)
    const text = 'ab\uD83D\uDE00c';
    const caretAfterEmoji = 4; // after pair
    const r = deleteText(
      text,
      { ...DEFAULT_TYPE_STATE, caret: { offset: caretAfterEmoji, preferNext: false } },
      'backward',
    );
    expect(r.text).toBe('abc');
    expect(r.state.caret.offset).toBe(2);
  });

  it('moveCaretGrapheme skips whole emoji', () => {
    const text = 'a\uD83D\uDE00b';
    expect(moveCaretGrapheme(text, 1, 1)).toBe(3);
    expect(moveCaretGrapheme(text, 3, -1)).toBe(1);
  });

  it('extend selection with shift-move', () => {
    const s = moveCaret('hello', DEFAULT_TYPE_STATE, 2, false);
    const ext = moveCaret('hello', s, 2, true);
    expect(ext.selection).toEqual({ start: 2, end: 4 });
    expect(ext.caret.offset).toBe(4);
  });

  it('IME compose preview and commit', () => {
    let s = beginIme(DEFAULT_TYPE_STATE, 'に');
    s = updateIme(s, 'ほん');
    expect(previewTextWithIme('ab', { ...s, caret: { offset: 1, preferNext: false } })).toBe(
      'aほんb',
    );
    const r = commitIme('ab', {
      ...s,
      caret: { offset: 1, preferNext: false },
    });
    expect(r.text).toBe('aほんb');
    expect(r.state.imeComposing).toBeNull();
    expect(cancelIme(s).imeComposing).toBeNull();
  });

  it('word jump skips spaces', () => {
    const s = moveCaretByWord(
      'foo bar',
      { ...DEFAULT_TYPE_STATE, caret: { offset: 0, preferNext: false } },
      1,
      false,
    );
    expect(s.caret.offset).toBe(4); // after "foo "
  });
});
