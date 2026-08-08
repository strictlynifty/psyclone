/**
 * Spot Healing Brush — proximity-match fill along the stroke (**P3-22**).
 * Mockup icon: healing. No source sample required (unlike Clone).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreSpotHealDabs,
  isCorePaintAvailable,
} from './corePaint.js';
import { getHealDiffusion, getSpotCreateTexture } from './healSource.js';
import { fitDocumentScale } from './paintSurface.js';

type Dab = { x: number; y: number; radius: number };

export function useSpotHealTool(): void {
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
    if (tool !== 'spotHeal') return;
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
      if (dabs.length === 0 || !activeLayerId || !isCorePaintAvailable()) return;
      void coreSpotHealDabs(
        activeLayerId,
        dabs,
        getSpotCreateTexture(),
        getHealDiffusion(),
      ).then((ok) => {
        if (ok) present();
      });
    };

    const scheduleFlush = (): void => {
      if (flushTimer.current) return;
      flushTimer.current = setTimeout(flush, 24);
    };

    const pushAlong = (x0: number, y0: number, x1: number, y1: number): void => {
      const radius = Math.max(2, brushSize * 0.5);
      const spacing = Math.max(1, radius * 0.35);
      let dx = x1 - x0;
      let dy = y1 - y0;
      let dist = Math.hypot(dx, dy);
      if (dist < 1e-6) {
        pending.current.push({ x: x1, y: y1, radius });
        scheduleFlush();
        return;
      }
      let traveled = residual.current;
      while (traveled + spacing <= dist) {
        traveled += spacing;
        const t = traveled / dist;
        pending.current.push({
          x: x0 + dx * t,
          y: y0 + dy * t,
          radius,
        });
      }
      residual.current = dist - traveled;
      scheduleFlush();
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p || !activeLayerId) return;
      painting.current = true;
      last.current = p;
      residual.current = 0;
      canvas.setPointerCapture(e.pointerId);
      pending.current.push({
        x: p.x,
        y: p.y,
        radius: Math.max(2, brushSize * 0.5),
      });
      scheduleFlush();
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting.current || !last.current) return;
      const p = map(e);
      if (!p) return;
      pushAlong(last.current.x, last.current.y, p.x, p.y);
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
      useSessionStore.getState().setStatusMessage('Spot Healing');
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
