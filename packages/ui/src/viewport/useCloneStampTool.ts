/**
 * Clone stamp — Alt-click sets source; paint copies patches in parallel.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { sourceOriginForStroke } from './alignedStamp.js';
import {
  getCloneAligned,
  getCloneLockedDelta,
  getCloneSampleAll,
  getCloneSamplePoint,
  setCloneLockedDelta,
  setCloneSource,
} from './cloneSource.js';
import {
  coreCloneStampDabs,
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

type Dab = {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  radius: number;
  hardness: number;
  flow: number;
};

export function useCloneStampTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  const painting = useRef(false);
  const destOrigin = useRef<{ x: number; y: number } | null>(null);
  const sourceOrigin = useRef<{ x: number; y: number } | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const residual = useRef(0);
  const pending = useRef<Dab[]>([]);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (tool !== 'clone') return;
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
      const batch = pending.current;
      pending.current = [];
      if (!activeLayerId || batch.length === 0) return;
      void coreCloneStampDabs(
        activeLayerId,
        batch,
        getCloneSampleAll(),
      ).then((ok) => {
        // Present only after batch flush — not per dab (web lag).
        if (ok) present();
      });
    };

    const scheduleFlush = (): void => {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(() => {
        flushTimer.current = null;
        flush();
      }, 48);
    };

    const queueAt = (p: { x: number; y: number }): void => {
      const so = sourceOrigin.current;
      const d0 = destOrigin.current;
      if (!so || !d0) return;
      const brush = useSessionStore.getState().brush;
      pending.current.push({
        dx: p.x,
        dy: p.y,
        sx: so.x + (p.x - d0.x),
        sy: so.y + (p.y - d0.y),
        radius: Math.max(0.5, brush.sizePx / 2),
        hardness: brush.hardness / 100,
        flow: brush.flow / 100,
      });
      scheduleFlush();
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p || !activeLayerId || !isCorePaintAvailable()) return;
      if (e.altKey) {
        setCloneSource({ x: p.x, y: p.y });
        useSessionStore
          .getState()
          .setStatusMessage(
            `Clone source @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
          );
        return;
      }
      const sample = getCloneSamplePoint();
      if (!sample) {
        useSessionStore.getState().setStatusMessage('Alt-click to set clone source');
        return;
      }
      painting.current = true;
      residual.current = 0;
      destOrigin.current = { x: p.x, y: p.y };
      const { sourceOrigin: so, nextLocked } = sourceOriginForStroke(
        { x: p.x, y: p.y },
        sample,
        getCloneAligned(),
        getCloneLockedDelta(),
      );
      sourceOrigin.current = so;
      setCloneLockedDelta(nextLocked);
      last.current = p;
      canvas.setPointerCapture(e.pointerId);
      queueAt(p);
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current) return;
      const p = map(e);
      if (!p) return;
      const brush = useSessionStore.getState().brush;
      const spacing = Math.max(0.5, brush.sizePx * 0.25);
      const x0 = last.current.x;
      const y0 = last.current.y;
      const dx = p.x - x0;
      const dy = p.y - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-6) return;
      const ux = dx / dist;
      const uy = dy / dist;
      let acc = residual.current;
      let traveled = 0;
      while (acc + spacing <= dist) {
        acc += spacing;
        traveled = acc;
        queueAt({ x: x0 + ux * traveled, y: y0 + uy * traveled });
      }
      residual.current = dist - traveled;
      last.current = p;
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting.current) return;
      painting.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      flush();
      destOrigin.current = null;
      sourceOrigin.current = null;
      last.current = null;
      residual.current = 0;
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      if (flushTimer.current) clearTimeout(flushTimer.current);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
