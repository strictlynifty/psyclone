/**
 * Background Eraser — erase pixels similar to the colour under the brush (**P3-21**).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreBackgroundEraserDabs,
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

type Dab = { x: number; y: number; radius: number; tolerance: number };

export function useBackgroundEraserTool(): void {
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
  const pending = useRef<Dab[]>([]);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (tool !== 'backgroundEraser') return;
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

    const present = (): void => {
      if (!coreDocumentHasPixels()) return;
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      void coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
    };

    const flush = (): void => {
      if (flushTimer.current) {
        clearTimeout(flushTimer.current);
        flushTimer.current = null;
      }
      const dabs = pending.current;
      pending.current = [];
      if (!activeLayerId || dabs.length === 0 || !isCorePaintAvailable()) return;
      void coreBackgroundEraserDabs(activeLayerId, dabs).then((ok) => {
        if (ok) present();
      });
    };

    const schedule = (): void => {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(flush, 32);
    };

    const queue = (p: { x: number; y: number }): void => {
      const tol = useSessionStore.getState().bucket.tolerance;
      pending.current.push({
        x: p.x,
        y: p.y,
        radius: Math.max(2, brushSize * 0.5),
        tolerance: Math.max(4, tol),
      });
      schedule();
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p || !activeLayerId) return;
      painting.current = true;
      residual.current = 0;
      last.current = p;
      canvas.setPointerCapture(e.pointerId);
      queue(p);
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current) return;
      const p = map(e);
      if (!p) return;
      const spacing = Math.max(1, brushSize * 0.3);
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
        queue({
          x: last.current.x + ux * traveled,
          y: last.current.y + uy * traveled,
        });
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
      flush();
      useSessionStore.getState().markDirty();
      useSessionStore.getState().setStatusMessage('Background Eraser');
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (flushTimer.current) clearTimeout(flushTimer.current);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY, brushSize]);
}
