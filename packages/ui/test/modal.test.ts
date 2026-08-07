import { describe, expect, it } from 'vitest';

import {
  beginTransform,
  beginType,
  cancelModal,
  commitModal,
  idleModal,
  isCommandBlocked,
  onToolSwitch,
} from '../src/modal/ModalSession.js';

describe('modal framework P2-27', () => {
  it('blocks merge while transforming', () => {
    const s = beginTransform();
    expect(isCommandBlocked(s, 'layer.mergeDown')).toBe(true);
    expect(isCommandBlocked(s, 'edit.undo')).toBe(false);
  });

  it('enter commits, esc cancels, tool switch commits', () => {
    expect(commitModal(beginTransform()).phase).toBe('committing');
    expect(cancelModal(beginTransform()).phase).toBe('cancelling');
    expect(onToolSwitch(beginTransform()).phase).toBe('committing');
    expect(idleModal().kind).toBe('none');
  });

  it('type modal is a distinct kind (P3-17)', () => {
    const t = beginType();
    expect(t.kind).toBe('type');
    expect(isCommandBlocked(t, 'layer.mergeDown')).toBe(true);
    expect(onToolSwitch(t).phase).toBe('committing');
  });
});