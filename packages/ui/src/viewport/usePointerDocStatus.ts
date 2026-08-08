/**
 * Track pointer document coordinates for the status bar (chrome only).
 */

import { useEffect } from 'react';

import { selectDocument, selectView, useSessionStore } from '@psyclone/ui-state';

import { fitDocumentScale } from './paintSurface.js';

export function usePointerDocStatus(): void {
  const doc = useSessionStore(selectDocument);
  const view = useSessionStore(selectView);
  const setPointerDoc = useSessionStore((s) => s.setPointerDoc);

  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const onMove = (e: PointerEvent): void => {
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
      if (scale <= 0) return;
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      if (x < -2 || y < -2 || x > doc.width + 2 || y > doc.height + 2) {
        setPointerDoc(null);
        return;
      }
      setPointerDoc({
        x: Math.round(x),
        y: Math.round(y),
      });
    };
    const onLeave = (): void => {
      setPointerDoc(null);
    };

    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerleave', onLeave);
    return () => {
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      setPointerDoc(null);
    };
  }, [
    doc.width,
    doc.height,
    view.zoom,
    view.panX,
    view.panY,
    setPointerDoc,
  ]);
}
