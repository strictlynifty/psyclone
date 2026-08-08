/**
 * Tool / brush keyboard dispatch — `02` §10.
 * Mounted once from AppShell; skips when typing in form fields.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  commitOpacityDigitBuf,
  isPaintingTool,
  opacityDigitStep,
  resolveToolLetter,
  stepBrushHardness,
  stepBrushSize,
} from '../tools/toolKeyboard.js';
import { nextBlendMode } from '../layers/blendCycle.js';
import { coreSetLayerBlend, isCorePaintAvailable } from '../viewport/corePaint.js';

const LIVE_TOOL_IDS = new Set([
  'move',
  'crop',
  'brush',
  'pencil',
  'eraser',
  'backgroundEraser',
  'magicEraser',
  'clone',
  'spotHeal',
  'heal',
  'patch',
  'redEye',
  'smudge',
  'bucket',
  'wand',
  'quickSelect',
  'gradient',
  'eyedropper',
  'colorSampler',
  'marquee',
  'ellipse',
  'lasso',
  'magneticLasso',
  'pen',
  'freeformPen',
  'curvaturePen',
  'addAnchor',
  'deleteAnchor',
  'convertAnchor',
  'pathSelect',
  'type',
  'shape',
  'hand',
  'zoom',
]);

function isTypingTarget(t: EventTarget | null): boolean {
  if (!t || !(t instanceof HTMLElement)) return false;
  return (
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT' ||
    t.isContentEditable
  );
}

export function useToolKeyboard(): void {
  const digitBuf = useRef('');
  const digitTimer = useRef(0);

  useEffect(() => {
    const clearDigitTimer = (): void => {
      if (digitTimer.current) {
        globalThis.clearTimeout(digitTimer.current);
        digitTimer.current = 0;
      }
    };

    const commitLayerOrBrushOpacity = (pct: number): void => {
      const st = useSessionStore.getState();
      const tool = st.activeToolId;
      if (isPaintingTool(tool)) {
        st.setBrush({ opacity: pct });
        st.setStatusMessage(`Brush opacity ${pct}%`);
        return;
      }
      const id = st.document.activeLayerId;
      if (!id) return;
      const op = Math.round((pct / 100) * 255);
      st.setLayerOpacity(id, op);
      if (isCorePaintAvailable()) {
        void coreSetLayerBlend(id, { opacity: op });
      }
      st.setStatusMessage(`Layer opacity ${pct}%`);
    };

    const onKey = (e: KeyboardEvent): void => {
      if (isTypingTarget(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const st = useSessionStore.getState();
      const key = e.key;

      // Brush size [ ] · hardness Shift+[ ] (paint tools + eraser family)
      if (key === '[' || key === ']') {
        if (!isPaintingTool(st.activeToolId)) return;
        e.preventDefault();
        const dir: 1 | -1 = key === ']' ? 1 : -1;
        if (e.shiftKey) {
          const h = stepBrushHardness(st.brush.hardness, dir);
          st.setBrush({ hardness: h });
          st.setStatusMessage(`Hardness ${h}%`);
        } else {
          const s = stepBrushSize(st.brush.sizePx, dir);
          st.setBrush({ sizePx: s });
          st.setStatusMessage(`Size ${s}px`);
        }
        return;
      }

      // Blend mode cycle Shift++ / Shift+-
      if (e.shiftKey && (key === '+' || key === '=' || key === '-' || key === '_')) {
        const id = st.document.activeLayerId;
        if (!id) return;
        e.preventDefault();
        const L = st.document.layers[id];
        if (!L) return;
        const reverse = key === '-' || key === '_';
        const mode = nextBlendMode(L.blendMode, reverse);
        st.setLayerBlendMode(id, mode);
        if (isCorePaintAvailable()) {
          void coreSetLayerBlend(id, { blendMode: mode });
        }
        st.setStatusMessage(`Blend “${mode.trim()}”`);
        return;
      }

      // Opacity digits 0–9
      if (/^[0-9]$/.test(key) && !e.shiftKey) {
        e.preventDefault();
        const step = opacityDigitStep(digitBuf.current, key);
        digitBuf.current = step.buf;
        clearDigitTimer();
        if (step.commitPct != null) {
          commitLayerOrBrushOpacity(step.commitPct);
          return;
        }
        // Wait for second digit (~400ms) then commit single digit
        digitTimer.current = globalThis.setTimeout(() => {
          const pct = commitOpacityDigitBuf(digitBuf.current);
          digitBuf.current = '';
          digitTimer.current = 0;
          if (pct != null) commitLayerOrBrushOpacity(pct);
        }, 400) as unknown as number;
        return;
      }

      // Tool letters — plain = last-used / primary; Shift+letter cycles flyout (`02`).
      if (key.length === 1 && /^[a-zA-Z]$/.test(key)) {
        const toolId = resolveToolLetter(
          key,
          st.activeToolId,
          e.shiftKey,
        );
        if (toolId && LIVE_TOOL_IDS.has(toolId)) {
          e.preventDefault();
          st.setActiveTool(toolId);
          return;
        }
      }
    };

    globalThis.addEventListener('keydown', onKey);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
      clearDigitTimer();
    };
  }, []);
}
