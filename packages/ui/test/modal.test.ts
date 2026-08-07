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
import {
  applyHandleDelta,
  defaultTransform,
} from '../src/tools/transform/index.js';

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

  it('applyHandleDelta scales from se corner', () => {
    const t = defaultTransform({ x: 10, y: 10, width: 100, height: 50 });
    const next = applyHandleDelta(t, 'se', 20, 10, false);
    expect(next.width).toBe(120);
    expect(next.height).toBe(60);
    expect(next.x).toBe(10);
  });
});