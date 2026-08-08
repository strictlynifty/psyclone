/**
 * Rectangular marquee — **P2-14 depth** (live drag selection, not decorative).
 *
 * Drag on canvas → document-space rect stored in session.selection.
 * Overlay drawn on the same document canvas (dashed stroke).
 * Delete/Backspace clears the rect on the active paint layer (erase fill).
 */

import { useEffect } from 'react';

import { asCommandId, runCommand, useSessionStore } from '@psyclone/ui-state';

import {
  coreClearLayerRect,
  coreClearSelection,
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreSetSelectionEllipse,
  coreSetSelectionRect,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import {
  clampMarqueeToDoc,
  marqueeRectFromDrag,
} from '../layers/marqueeRect.js';
import {
  combineModeFromModifiers,
  combineModeLabel,
  type SelectionCombineMode,
} from '../layers/selectionCombine.js';
import { marqueeSettings } from './marqueeSettings.js';

export function useMarqueeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const selection = useSessionStore((s) => s.selection);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  // Draw selection overlay after present (repaint path also redraws — soft).
  useEffect(() => {
    if (!selection || selection.width < 1 || selection.height < 1) return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const pad = 24 * dpr;
    const { scale, ox, oy } = fitDocumentScale(
      canvas.width,
      canvas.height,
      width,
      height,
      zoom,
      pad,
      panX,
      panY,
    );
    ctx.save();
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.setLineDash([6 * dpr, 4 * dpr]);
    ctx.strokeRect(
      ox + selection.x * scale + 0.5,
      oy + selection.y * scale + 0.5,
      selection.width * scale,
      selection.height * scale,
    );
    ctx.restore();
  }, [selection, width, height, zoom, panX, panY]);

  useEffect(() => {
    if (tool !== 'marquee' && tool !== 'ellipse') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;
    const isEllipse = tool === 'ellipse';

    let dragging = false;
    let x0 = 0;
    let y0 = 0;
    /** Combine mode latched at pointerdown (PS: Shift add / Alt sub while starting). */
    let combineMode: ReturnType<typeof combineModeFromModifiers> = 'new';

    const map = (e: PointerEvent): { x: number; y: number } | null => {
      if (width <= 0 || height <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const cssX = e.clientX - rect.left;
      const cssY = e.clientY - rect.top;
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
      const x = (cssX - ox) / scale;
      const y = (cssY - oy) / scale;
      return { x, y };
    };

    const commitSel = (
      sel: { x: number; y: number; width: number; height: number },
      mode: SelectionCombineMode,
      label: string,
    ): void => {
      if (isCorePaintAvailable()) {
        if (isEllipse) {
          void coreSetSelectionEllipse(
            sel.x,
            sel.y,
            sel.width,
            sel.height,
            mode,
          );
        } else {
          void coreSetSelectionRect(sel.x, sel.y, sel.width, sel.height, mode);
        }
      }
      useSessionStore
        .getState()
        .setStatusMessage(
          `${label} ${sel.width}×${sel.height} @ (${sel.x},${sel.y}) · ${combineModeLabel(mode)}`,
        );
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p) return;
      // Latch combine at start so drag Shift (1:1) does not steal add/sub.
      combineMode = combineModeFromModifiers(e.shiftKey, e.altKey);

      // Single Row / Single Column: one-click full span (rect marquee only).
      if (!isEllipse && marqueeSettings.style === 'singleRow') {
        const sel = clampMarqueeToDoc(
          { x: 0, y: Math.floor(p.y), width, height: 1 },
          width,
          height,
        );
        useSessionStore.getState().setSelection(sel);
        commitSel(sel, combineMode, 'Single Row');
        return;
      }
      if (!isEllipse && marqueeSettings.style === 'singleColumn') {
        const sel = clampMarqueeToDoc(
          { x: Math.floor(p.x), y: 0, width: 1, height },
          width,
          height,
        );
        useSessionStore.getState().setSelection(sel);
        commitSel(sel, combineMode, 'Single Column');
        return;
      }

      dragging = true;
      x0 = p.x;
      y0 = p.y;
      canvas.setPointerCapture(e.pointerId);
      // Preview only the drag rect in session; core mask combine on release.
      useSessionStore.getState().setSelection({
        x: Math.floor(p.x),
        y: Math.floor(p.y),
        width: 1,
        height: 1,
      });
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging) return;
      const p = map(e);
      if (!p) return;
      // Shift = 1:1 constraint; Alt = from centre (Photoshop marquee modifiers).
      const raw = marqueeRectFromDrag(x0, y0, p.x, p.y, {
        constrain: e.shiftKey,
        fromCenter: e.altKey,
      });
      useSessionStore
        .getState()
        .setSelection(clampMarqueeToDoc(raw, width, height));
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      const sel = useSessionStore.getState().selection;
      if (sel) {
        commitSel(
          sel,
          combineMode,
          isEllipse ? 'Ellipse' : 'Marquee',
        );
      }
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        useSessionStore.getState().setSelection(null);
        if (isCorePaintAvailable()) void coreClearSelection();
        useSessionStore.getState().setStatusMessage('Selection cleared');
        return;
      }
      if (e.key === 'Enter' && useSessionStore.getState().selection) {
        e.preventDefault();
        void runCommand(asCommandId('image.cropToSelection'));
        return;
      }
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const sel = useSessionStore.getState().selection;
      const doc = useSessionStore.getState().document;
      if (!sel || !doc.activeLayerId || !isCorePaintAvailable()) return;
      e.preventDefault();
      // Clear selection region: load transparent rect (destructive cut).
      void clearSelectionRegion(doc.activeLayerId, sel).then((ok) => {
        if (ok && coreDocumentHasPixels()) {
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[data-testid="document-canvas"]',
          );
          const v = useSessionStore.getState().view;
          if (canvas) {
            void coreFlattenToCanvas(
              canvas,
              doc.width,
              doc.height,
              v.zoom,
              v.panX,
              v.panY,
            );
          }
          useSessionStore.getState().setStatusMessage('Cleared selection on active layer');
        }
      });
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    globalThis.addEventListener('keydown', onKey);
    useSessionStore
      .getState()
      .setStatusMessage(
        `${isEllipse ? 'Ellipse' : 'Marquee'}: drag · Shift 1:1 · Alt from centre · Esc clear`,
      );

    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [tool, width, height, zoom, panX, panY]);
}

async function clearSelectionRegion(
  layerId: string,
  sel: { x: number; y: number; width: number; height: number },
): Promise<boolean> {
  return coreClearLayerRect(layerId, sel.x, sel.y, sel.width, sel.height);
}
