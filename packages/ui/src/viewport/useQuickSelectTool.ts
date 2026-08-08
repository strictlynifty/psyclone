/**
 * Quick Selection — drag brush expands selection by colour similarity (**P3-21**).
 * Alt = subtract dab; Shift+Alt = new/replace; default = add/grow.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreQuickSelect,
  coreSelectionBounds,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import {
  combineModeLabel,
  quickSelectModeFromModifiers,
  type SelectionCombineMode,
} from '../layers/selectionCombine.js';
import { sampleScopeSettings } from './sampleScope.js';

export function useQuickSelectTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const brushSize = useSessionStore((s) => s.brush.sizePx);

  const painting = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const residual = useRef(0);
  const busy = useRef(false);
  const mode = useRef<SelectionCombineMode>('add');

  useEffect(() => {
    if (tool !== 'quickSelect') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const map = (e: PointerEvent): { x: number; y: number } | null => {
      if (width < 1 || height < 1) return null;
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      return {
        x: (e.clientX - rect.left - ox) / scale,
        y: (e.clientY - rect.top - oy) / scale,
      };
    };

    const dab = (x: number, y: number): void => {
      if (!activeLayerId || !isCorePaintAvailable() || busy.current) return;
      busy.current = true;
      const radius = Math.max(2, Math.round(brushSize * 0.4));
      const fuzz = Math.max(8, useSessionStore.getState().bucket.tolerance);
      void coreQuickSelect(
        activeLayerId,
        Math.floor(x),
        Math.floor(y),
        fuzz,
        radius,
        mode.current,
        sampleScopeSettings.sampleAllLayers,
      ).then(async (ok) => {
        busy.current = false;
        if (!ok) return;
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
        }
      });
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p || !activeLayerId) {
        useSessionStore
          .getState()
          .setStatusMessage('Quick Select needs core + active layer');
        return;
      }
      painting.current = true;
      residual.current = 0;
      last.current = p;
      mode.current = quickSelectModeFromModifiers(e.shiftKey, e.altKey);
      canvas.setPointerCapture(e.pointerId);
      dab(p.x, p.y);
      useSessionStore
        .getState()
        .setStatusMessage(
          `Quick Select · ${combineModeLabel(mode.current)} · drag · Alt subtract`,
        );
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current) return;
      const p = map(e);
      if (!p) return;
      const spacing = Math.max(2, brushSize * 0.25);
      const dx = p.x - last.current.x;
      const dy = p.y - last.current.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6) return;
      let acc = residual.current;
      let traveled = 0;
      const ux = dx / dist;
      const uy = dy / dist;
      while (acc + spacing <= dist) {
        acc += spacing;
        traveled = acc;
        dab(last.current.x + ux * traveled, last.current.y + uy * traveled);
      }
      residual.current = dist - traveled;
      last.current = p;
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting.current) return;
      painting.current = false;
      last.current = null;
      residual.current = 0;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      void coreSelectionBounds().then((b) => {
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Quick Select ${b.bounds.width}×${b.bounds.height} · ${combineModeLabel(mode.current)}`,
            );
        }
      });
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    useSessionStore
      .getState()
      .setStatusMessage('Quick Select: drag grow · Alt subtract · Shift+Alt new');
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY, brushSize]);
}
