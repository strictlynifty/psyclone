/**
 * Hand pan + Zoom click tools — live viewport tools (not decorative).
 *
 * Hand: drag to pan `view.panX/panY`.
 * Zoom: click zoom in, Alt/Option+click zoom out, around pointer.
 */

import { useEffect } from 'react';

import { useSessionStore, zoomAt, panBy } from '@psyclone/ui-state';

export function useViewTools(): void {
  const tool = useSessionStore((s) => s.activeToolId);

  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;
    if (tool !== 'hand' && tool !== 'zoom') return;

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent): void => {
      if (tool === 'hand') {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
        return;
      }
      if (tool === 'zoom') {
        const rect = canvas.getBoundingClientRect();
        const ax = e.clientX - rect.left;
        const ay = e.clientY - rect.top;
        const factor = e.altKey || e.button === 2 ? 1 / 1.25 : 1.25;
        const view = useSessionStore.getState().view;
        const doc = useSessionStore.getState().document;
        // Anchor: pan is applied as offset on letterbox centre (see fitDocumentScale).
        const fit = Math.min(
          (rect.width - 48) / Math.max(1, doc.width),
          (rect.height - 48) / Math.max(1, doc.height),
          1,
        );
        const scale = Math.max(1e-6, fit * Math.max(0.05, Math.min(32, view.zoom)));
        const dw = doc.width * scale;
        const dh = doc.height * scale;
        const ox = (rect.width - dw) / 2 - view.panX * scale;
        const oy = (rect.height - dh) / 2 - view.panY * scale;
        const docX = (ax - ox) / scale;
        const docY = (ay - oy) / scale;
        useSessionStore.getState().setView(zoomAt(view, factor, docX, docY));
        useSessionStore
          .getState()
          .setStatusMessage(
            `Zoom ${Math.round(useSessionStore.getState().view.zoom * 100)}% · ${doc.title}`,
          );
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging || tool !== 'hand') return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const view = useSessionStore.getState().view;
      // CSS drag → document pan so content follows the hand.
      // fitDocumentScale uses pan * scale; scale ≈ fit * zoom, so Δpan ≈ −Δcss / scale.
      // Use zoom as an approx when letterbox fit is unknown mid-drag (repaint reads pan).
      const approxScale = Math.max(0.05, view.zoom);
      useSessionStore.getState().setView(panBy(view, -dx / approxScale, -dy / approxScale));
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      canvas.style.cursor = tool === 'hand' ? 'grab' : 'zoom-in';
    };

    canvas.style.cursor = tool === 'hand' ? 'grab' : 'zoom-in';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('contextmenu', (ev) => {
      if (tool === 'zoom') ev.preventDefault();
    });

    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool]);
}

