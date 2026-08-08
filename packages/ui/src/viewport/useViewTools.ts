/**
 * Hand pan + Zoom click / marquee tools.
 *
 * Hand pan updates view.pan only; AppShell blits the doc cache (no FlattenRgba).
 * That separation is mandatory — re-flattening every pointermove caused multi-minute
 * backlogs (1 frame / ~5s).
 *
 * Zoom: click = ±1.25× at point (Alt = out); drag marquee ≥8 CSS px = fit rect.
 * Double-click Hand or Zoom = Fit on Screen (View ▸ Fit / Cmd+0).
 */

import { useEffect } from 'react';

import { useSessionStore, zoomAt, panBy } from '@psyclone/ui-state';

import { blitDocCacheToViewport, hasDocCache } from './viewPresent.js';
import { coreFlattenToCanvas, isCorePaintAvailable } from './corePaint.js';
import {
  fitDocumentView,
  zoomMarqueeDocRect,
  zoomToSelectionView,
} from '../view/viewCommands.js';

function presentView(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
): void {
  if (
    !blitDocCacheToViewport(canvas, docW, docH, zoom, panX, panY) &&
    isCorePaintAvailable()
  ) {
    void coreFlattenToCanvas(canvas, docW, docH, zoom, panX, panY);
  }
}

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

    // Zoom marquee rubber-band (CSS coords relative to canvas rect).
    let zoomDrag = false;
    let zoomStartX = 0;
    let zoomStartY = 0;
    let zoomEndX = 0;
    let zoomEndY = 0;
    let overlay: HTMLDivElement | null = null;

    // Double-click → fit (Hand or Zoom tool).
    let lastClickT = 0;
    let lastClickX = 0;
    let lastClickY = 0;

    const letterboxScale = (): number => {
      const view = useSessionStore.getState().view;
      const doc = useSessionStore.getState().document;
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

    const cssToDoc = (
      cssX: number,
      cssY: number,
    ): { x: number; y: number } => {
      const view = useSessionStore.getState().view;
      const doc = useSessionStore.getState().document;
      const rect = canvas.getBoundingClientRect();
      const fit = Math.min(
        (rect.width - 48) / Math.max(1, doc.width),
        (rect.height - 48) / Math.max(1, doc.height),
        1,
      );
      const scale = Math.max(
        1e-6,
        fit * Math.max(0.05, Math.min(32, view.zoom)),
      );
      const dw = doc.width * scale;
      const dh = doc.height * scale;
      const ox = (rect.width - dw) / 2 - view.panX * scale;
      const oy = (rect.height - dh) / 2 - view.panY * scale;
      return {
        x: (cssX - ox) / scale,
        y: (cssY - oy) / scale,
      };
    };

    const ensureOverlay = (): HTMLDivElement => {
      if (overlay) return overlay;
      const el = document.createElement('div');
      el.setAttribute('data-testid', 'zoom-marquee');
      el.style.cssText = [
        'position:fixed',
        'pointer-events:none',
        'z-index:40',
        'border:1px solid rgba(0,230,255,0.95)',
        'background:rgba(0,230,255,0.08)',
        'box-sizing:border-box',
        'display:none',
      ].join(';');
      document.body.appendChild(el);
      overlay = el;
      return el;
    };

    const paintMarquee = (): void => {
      const el = ensureOverlay();
      const rect = canvas.getBoundingClientRect();
      const x0 = Math.min(zoomStartX, zoomEndX);
      const y0 = Math.min(zoomStartY, zoomEndY);
      const w = Math.abs(zoomEndX - zoomStartX);
      const h = Math.abs(zoomEndY - zoomStartY);
      el.style.display = 'block';
      el.style.left = `${rect.left + x0}px`;
      el.style.top = `${rect.top + y0}px`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
    };

    const clearMarquee = (): void => {
      if (overlay) {
        overlay.style.display = 'none';
      }
    };

    const removeOverlay = (): void => {
      if (overlay) {
        overlay.remove();
        overlay = null;
      }
    };

    const applyFit = (): void => {
      const doc = useSessionStore.getState().document;
      const rect = canvas.getBoundingClientRect();
      const next = fitDocumentView(
        doc.width,
        doc.height,
        rect.width,
        rect.height,
      );
      useSessionStore.getState().setView(next);
      presentView(
        canvas,
        doc.width,
        doc.height,
        next.zoom,
        next.panX,
        next.panY,
      );
      useSessionStore
        .getState()
        .setStatusMessage(
          `Fit on Screen · ${Math.round(next.zoom * 100)}% · ${doc.title}`,
        );
    };

    const isDoubleClick = (e: PointerEvent): boolean => {
      const now = performance.now();
      const dt = now - lastClickT;
      const dx = e.clientX - lastClickX;
      const dy = e.clientY - lastClickY;
      const ok = dt > 0 && dt < 350 && dx * dx + dy * dy < 36;
      lastClickT = now;
      lastClickX = e.clientX;
      lastClickY = e.clientY;
      return ok;
    };

    const flushPan = (): void => {
      raf = 0;
      if (pendingDx === 0 && pendingDy === 0) return;
      const scale = letterboxScale();
      // CSS delta → device-ish: clientX is CSS; canvas scale may differ.
      const cssToDevice =
        canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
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
      if (isDoubleClick(e)) {
        // Double-click Hand or Zoom → Fit on Screen (Photoshop parity).
        e.preventDefault();
        applyFit();
        return;
      }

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
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        zoomDrag = true;
        zoomStartX = e.clientX - rect.left;
        zoomStartY = e.clientY - rect.top;
        zoomEndX = zoomStartX;
        zoomEndY = zoomStartY;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        // Click zoom is deferred to pointerup so a marquee can win.
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (dragging && tool === 'hand') {
        pendingDx += e.clientX - lastX;
        pendingDy += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        // Coalesce to one pan update per animation frame.
        if (raf === 0) raf = requestAnimationFrame(flushPan);
        return;
      }
      if (zoomDrag && tool === 'zoom') {
        const rect = canvas.getBoundingClientRect();
        zoomEndX = e.clientX - rect.left;
        zoomEndY = e.clientY - rect.top;
        paintMarquee();
      }
    };

    const onUp = (e: PointerEvent): void => {
      if (dragging) {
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
        return;
      }

      if (!zoomDrag || tool !== 'zoom') return;
      zoomDrag = false;
      clearMarquee();
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }

      const rect = canvas.getBoundingClientRect();
      zoomEndX = e.clientX - rect.left;
      zoomEndY = e.clientY - rect.top;

      const doc = useSessionStore.getState().document;
      const view = useSessionStore.getState().view;
      const marquee = zoomMarqueeDocRect(
        zoomStartX,
        zoomStartY,
        zoomEndX,
        zoomEndY,
        cssToDoc,
      );

      if (marquee) {
        // Drag marquee: zoom so the rect fills the viewport.
        // Alt/right-button still means zoom *out* via click path only;
        // marquee always zooms *to* the rect (PS behaviour).
        const next = zoomToSelectionView(
          view,
          marquee,
          rect.width,
          rect.height,
        );
        useSessionStore.getState().setView(next);
        presentView(
          canvas,
          doc.width,
          doc.height,
          next.zoom,
          next.panX,
          next.panY,
        );
        useSessionStore
          .getState()
          .setStatusMessage(
            `Zoom marquee · ${Math.round(next.zoom * 100)}% · ${doc.title}`,
          );
        return;
      }

      // Small drag / click: ±1.25× at point (Alt or right-button = out).
      const ax = zoomStartX;
      const ay = zoomStartY;
      const factor = e.altKey || e.button === 2 ? 1 / 1.25 : 1.25;
      const p = cssToDoc(ax, ay);
      const next = zoomAt(view, factor, p.x, p.y);
      useSessionStore.getState().setView(next);
      presentView(
        canvas,
        doc.width,
        doc.height,
        next.zoom,
        next.panX,
        next.panY,
      );
      useSessionStore
        .getState()
        .setStatusMessage(
          `Zoom ${Math.round(next.zoom * 100)}% · ${doc.title}`,
        );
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

    useSessionStore
      .getState()
      .setStatusMessage(
        tool === 'hand'
          ? 'Hand: drag pan · double-click Fit on Screen'
          : 'Zoom: click in/Alt out · drag marquee · double-click Fit',
      );

    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      removeOverlay();
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('contextmenu', onContext);
    };
  }, [tool]);
}
