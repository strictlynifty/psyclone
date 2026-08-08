/**
 * Healing Brush — Alt-click source, drag to seamless-clone (**P3-22**).
 * Uses mean-color match (Poisson-lite) unlike plain Clone Stamp.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreHealDabs,
  isCorePaintAvailable,
} from './corePaint.js';
import { sourceOriginForStroke } from './alignedStamp.js';
import {
  getHealAligned,
  getHealDiffusion,
  getHealLockedDelta,
  getHealPatternId,
  getHealSampleAll,
  getHealSource,
  getHealSourceMode,
  setHealLockedDelta,
  setHealSource,
} from './healSource.js';
import { fitDocumentScale } from './paintSurface.js';

type Dab = {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  radius: number;
};

export function useHealTool(): void {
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
    if (tool !== 'heal') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    // Source crosshair on ants overlay (doc space → view).
    let raf = 0;
    const drawSource = (): void => {
      raf = requestAnimationFrame(drawSource);
      const src = getHealSource();
      const ov = document.getElementById('psy-ants-overlay') as HTMLCanvasElement | null;
      if (!ov || !src || width < 1) return;
      // Light mark only when ants overlay exists; ants tick clears — re-stamp after.
      const ctx = ov.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const { scale, ox, oy } = fitDocumentScale(
        ov.width / dpr,
        ov.height / dpr,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      const vx = ox + src.x * scale;
      const vy = oy + src.y * scale;
      const r = 8 * dpr;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 230, 255, 0.95)';
      ctx.lineWidth = 1.5 * dpr;
      ctx.beginPath();
      ctx.moveTo(vx - r, vy);
      ctx.lineTo(vx + r, vy);
      ctx.moveTo(vx, vy - r);
      ctx.lineTo(vx, vy + r);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(vx, vy, r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    raf = requestAnimationFrame(drawSource);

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
      const usePattern = getHealSourceMode() === 'pattern';
      const patternId = getHealPatternId() ?? '';
      void coreHealDabs(
        activeLayerId,
        batch,
        getHealSampleAll(),
        getHealDiffusion(),
        usePattern,
        patternId,
      ).then((ok) => {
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
      });
      scheduleFlush();
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p || !activeLayerId || !isCorePaintAvailable()) return;
      if (e.altKey) {
        setHealSource({ x: p.x, y: p.y });
        useSessionStore
          .getState()
          .setStatusMessage(
            `Heal source @ (${Math.floor(p.x)},${Math.floor(p.y)})`,
          );
        return;
      }
      const src = getHealSource();
      if (!src) {
        useSessionStore.getState().setStatusMessage('Alt-click to set heal source');
        return;
      }
      painting.current = true;
      residual.current = 0;
      destOrigin.current = { x: p.x, y: p.y };
      const { sourceOrigin: so, nextLocked } = sourceOriginForStroke(
        { x: p.x, y: p.y },
        src,
        getHealAligned(),
        getHealLockedDelta(),
      );
      sourceOrigin.current = so;
      setHealLockedDelta(nextLocked);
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
      last.current = null;
      residual.current = 0;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      flush();
      useSessionStore.getState().markDirty();
      useSessionStore.getState().setStatusMessage('Healing Brush');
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
      cancelAnimationFrame(raf);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
