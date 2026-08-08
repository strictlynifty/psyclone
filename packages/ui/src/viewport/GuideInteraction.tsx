/**
 * Interactive guide move/delete when guides unlocked (`02` §6.4).
 * Hit-tests guides in document space; drag to move, drag off canvas to delete.
 * Pointer events only when a guide is under the cursor so tools stay usable.
 */

import { useEffect } from 'react';

import {
  selectDocument,
  selectGuides,
  selectGuidesLocked,
  selectGuidesVisible,
  selectView,
  useSessionStore,
} from '@psyclone/ui-state';

import { fitDocumentScale } from './paintSurface.js';
import { hitTestGuide } from './guidesGrid.js';

export function useGuideInteraction(): void {
  const guidesOn = useSessionStore(selectGuidesVisible);
  const locked = useSessionStore(selectGuidesLocked);
  const guides = useSessionStore(selectGuides);
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const moveGuide = useSessionStore((s) => s.moveGuide);
  const removeGuide = useSessionStore((s) => s.removeGuide);

  useEffect(() => {
    if (!guidesOn || locked || guides.length === 0) return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    let dragId: string | null = null;
    let dragOrient: 'h' | 'v' | null = null;

    const map = (e: PointerEvent): { x: number; y: number } | null => {
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        doc.width,
        doc.height,
        view.zoom,
        24,
        view.panX,
        view.panY,
      );
      if (scale <= 0) return null;
      return {
        x: (e.clientX - rect.left - ox) / scale,
        y: (e.clientY - rect.top - oy) / scale,
      };
    };

    const tolDoc = (): number => {
      const rect = canvas.getBoundingClientRect();
      const { scale } = fitDocumentScale(
        rect.width,
        rect.height,
        doc.width,
        doc.height,
        view.zoom,
        24,
        view.panX,
        view.panY,
      );
      // ~6 CSS px hit radius in doc space
      return scale > 0 ? 6 / scale : 4;
    };

    const onMoveCursor = (e: PointerEvent): void => {
      if (dragId) return;
      const p = map(e);
      if (!p) {
        canvas.style.cursor = '';
        return;
      }
      const hit = hitTestGuide(
        useSessionStore.getState().guides,
        p.x,
        p.y,
        tolDoc(),
      );
      canvas.style.cursor = hit
        ? hit.orientation === 'v'
          ? 'ew-resize'
          : 'ns-resize'
        : '';
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p) return;
      const hit = hitTestGuide(
        useSessionStore.getState().guides,
        p.x,
        p.y,
        tolDoc(),
      );
      if (!hit) return;
      e.preventDefault();
      e.stopPropagation();
      dragId = hit.id;
      dragOrient = hit.orientation;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragId || !dragOrient) {
        onMoveCursor(e);
        return;
      }
      const p = map(e);
      if (!p) return;
      const pos =
        dragOrient === 'v'
          ? Math.max(0, Math.min(doc.width, Math.round(p.x)))
          : Math.max(0, Math.min(doc.height, Math.round(p.y)));
      moveGuide(dragId, pos);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragId || !dragOrient) return;
      const p = map(e);
      const id = dragId;
      const orient = dragOrient;
      dragId = null;
      dragOrient = null;
      canvas.style.cursor = '';
      // Drag off document → delete (like PS drag to ruler / off canvas).
      if (!p) {
        removeGuide(id);
        return;
      }
      const off =
        orient === 'v'
          ? p.x < -8 || p.x > doc.width + 8
          : p.y < -8 || p.y > doc.height + 8;
      if (off) {
        removeGuide(id);
        useSessionStore.getState().setStatusMessage('Guide deleted');
      }
    };

    canvas.addEventListener('pointerdown', onDown, true);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown, true);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.style.cursor = '';
    };
  }, [
    guidesOn,
    locked,
    guides,
    doc.width,
    doc.height,
    view.zoom,
    view.panX,
    view.panY,
    moveGuide,
    removeGuide,
  ]);
}
