/**
 * Hand pan + Zoom click tools.
 *
 * Hand pan updates view.pan only; AppShell blits the doc cache (no FlattenRgba).
 * That separation is mandatory — re-flattening every pointermove caused multi-minute
 * backlogs (1 frame / ~5s).
 */

import { useEffect } from 'react';

import { useSessionStore, zoomAt, panBy } from '@psyclone/ui-state';

import { blitDocCacheToViewport, hasDocCache } from './viewPresent.js';
import { coreFlattenToCanvas, isCorePaintAvailable } from './corePaint.js';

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
    /** Device-px drag accumulated; convert to doc pan using real letterbox scale. */
    let pendingDx = 0;
    let pendingDy = 0;
    let raf = 0;

    const letterboxScale = (): number => {
      const view = useSessionStore.getState().view;
      const doc = useSessionStore.getState().document;
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      // Match fitDocumentScale on device pixels (canvas backing store).
      const pad = 24 * dpr;
      const fit = Math.min(
        (canvas.width - pad * 2) / Math.max(1, doc.width),
        (canvas.height - pad * 2) / Math.max(1, doc.height),
        1,
      );
      return Math.max(1e-6, fit * Math.max(0.05, Math.min(32, view.zoom)));
    };

    const flushPan = (): void => {
      raf = 0;
      if (pendingDx === 0 && pendingDy === 0) return;
      const scale = letterboxScale();
      // CSS delta → device-ish: clientX is CSS; canvas scale may differ.
      // client delta is CSS px; backing scale ≈ dpr for draw, but fit uses canvas.width.
      const cssToDevice = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
      const dxDoc = -(pendingDx * cssToDevice) / scale;
      const dyDoc = -(pendingDy * cssToDevice) / scale;
      pendingDx = 0;
      pendingDy = 0;
      const view = useSessionStore.getState().view;
      useSessionStore.getState().setView(panBy(view, dxDoc, dyDoc));
      // Immediate sync blit — never FlattenRgba here (cold cache: skip until seed finishes).
      const doc = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      if (hasDocCache()) {
        blitDocCacheToViewport(
          canvas,
          doc.width,
          doc.height,
          v.zoom,
          v.panX,
          v.panY,
        );
      }
      // If cache is still cold, AppShell's view effect may schedule one warm-up flatten;
      // we deliberately do not queue FlattenRgba per rAF.
    };

    const onDown = (e: PointerEvent): void => {
      if (tool === 'hand') {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        pendingDx = 0;
        pendingDy = 0;
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = 'grabbing';
        // Ensure cache exists once at drag start (not every move).
        if (!hasDocCache() && isCorePaintAvailable()) {
          const doc = useSessionStore.getState().document;
          const view = useSessionStore.getState().view;
          void coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            view.zoom,
            view.panX,
            view.panY,
          );
        }
        return;
      }
      if (tool === 'zoom') {
        const rect = canvas.getBoundingClientRect();
        const ax = e.clientX - rect.left;
        const ay = e.clientY - rect.top;
        const factor = e.altKey || e.button === 2 ? 1 / 1.25 : 1.25;
        const view = useSessionStore.getState().view;
        const doc = useSessionStore.getState().document;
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
        // Zoom: blit cache with new zoom (one Flatten only if cache cold).
        const v2 = useSessionStore.getState().view;
        if (
          !blitDocCacheToViewport(
            canvas,
            doc.width,
            doc.height,
            v2.zoom,
            v2.panX,
            v2.panY,
          ) &&
          isCorePaintAvailable()
        ) {
          void coreFlattenToCanvas(
            canvas,
            doc.width,
            doc.height,
            v2.zoom,
            v2.panX,
            v2.panY,
          );
        }
        useSessionStore
          .getState()
          .setStatusMessage(
            `Zoom ${Math.round(useSessionStore.getState().view.zoom * 100)}% · ${doc.title}`,
          );
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging || tool !== 'hand') return;
      pendingDx += e.clientX - lastX;
      pendingDy += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      // Coalesce to one pan update per animation frame.
      if (raf === 0) raf = requestAnimationFrame(flushPan);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging) return;
      dragging = false;
      if (raf !== 0) {
        cancelAnimationFrame(raf);
        flushPan();
      }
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
    const onContext = (ev: Event): void => {
      if (tool === 'zoom') ev.preventDefault();
    };
    canvas.addEventListener('contextmenu', onContext);

    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('contextmenu', onContext);
    };
  }, [tool]);
}
