/**
 * Hold Space → temporary Hand tool (PS convention).
 * Restores previous tool on Space up. Skips when typing.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

function isTypingTarget(t: EventTarget | null): boolean {
  if (!t || !(t instanceof HTMLElement)) return false;
  return (
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT' ||
    t.isContentEditable
  );
}

export function useSpaceHand(): void {
  const prevTool = useRef<string | null>(null);
  const holding = useRef(false);

  useEffect(() => {
    const onDown = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.repeat) return;
      if (isTypingTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const st = useSessionStore.getState();
      // Don't steal Space from type tool text entry (canvas type uses contenteditable sometimes)
      if (
        st.activeToolId === 'type' ||
        st.activeToolId === 'typeVertical' ||
        st.activeToolId === 'typeMask' ||
        st.activeToolId === 'typeVerticalMask'
      ) {
        return;
      }
      e.preventDefault();
      if (holding.current) return;
      holding.current = true;
      prevTool.current = st.activeToolId;
      if (st.activeToolId !== 'hand') {
        st.setActiveTool('hand');
        st.setStatusMessage('Hand (Space) — release to restore tool');
      }
    };
    const onUp = (e: KeyboardEvent): void => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (!holding.current) return;
      holding.current = false;
      const restore = prevTool.current;
      prevTool.current = null;
      if (restore && restore !== 'hand') {
        useSessionStore.getState().setActiveTool(restore);
      }
    };
    const onBlur = (): void => {
      if (!holding.current) return;
      holding.current = false;
      const restore = prevTool.current;
      prevTool.current = null;
      if (restore && restore !== 'hand') {
        useSessionStore.getState().setActiveTool(restore);
      }
    };

    globalThis.addEventListener('keydown', onDown);
    globalThis.addEventListener('keyup', onUp);
    globalThis.addEventListener('blur', onBlur);
    return () => {
      globalThis.removeEventListener('keydown', onDown);
      globalThis.removeEventListener('keyup', onUp);
      globalThis.removeEventListener('blur', onBlur);
    };
  }, []);
}
