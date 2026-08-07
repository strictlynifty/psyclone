/**
 * Pointer paint binding for brush tool — **P2-24**.
 *
 * Prefers the core stroke path (BeginStroke / StrokeSamples / EndStroke → TileStore).
 * Falls back to local paintSurface when the core is unavailable (tests, failed boot).
 * Residual spacing carries across pointermove events (`06` §2.2).
 */

import { useEffect } from 'react';

import type { BrushSpec } from '@psyclone/shared-types';
import { useSessionStore } from '@psyclone/ui-state';

import {
  coreBeginStroke,
  coreEndStroke,
  coreFlattenToCanvas,
  coreFlushSamples,
  coreQueueSample,
  isCorePaintAvailable,
} from './corePaint.js';
import {
  compositeToCanvas,
  ensureLayerSurface,
  fitDocumentScale,
  stampDab,
} from './paintSurface.js';

function hexToRgba(hex: string | undefined): [number, number, number, number] {
  const h = (hex ?? '#000000').replace('#', '');
  if (h.length !== 6) return [0, 0, 0, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

// Residual spacing carries across pointermove events within a stroke (06 §2.2).
// It is reset only on stroke end (pointerup), never per move. Local-path only;
// core StrokeEngine owns residual when using the worker path.
let residual = 0;
let last: { x: number; y: number } | null = null;
let painting = false;
let useCore = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void coreFlushSamples();
  }, 4); // 03 §6.3 4 ms batch timer
}

export function usePaintTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const doc = useSessionStore((s) => s.document);
  const zoom = useSessionStore((s) => s.view.zoom);

  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const mapEvent = (e: PointerEvent): { x: number; y: number } | null => {
      if (doc.width <= 0 || doc.height <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const cssX = e.clientX - rect.left;
      const cssY = e.clientY - rect.top;
      // CSS-pixel fit must match compositeToCanvas's device-pixel letterbox.
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        doc.width,
        doc.height,
        zoom,
        24,
      );
      const x = (cssX - ox) / scale;
      const y = (cssY - oy) / scale;
      if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null;
      return { x, y };
    };

    const repaintLocal = (): void => {
      const visible = doc.roots.filter((id) => doc.layers[id]?.visible);
      for (const id of doc.roots) {
        const layer = doc.layers[id];
        if (!layer) continue;
        const isBg = id === doc.roots[0];
        const rgba = hexToRgba(layer.previewColor);
        ensureLayerSurface(
          id,
          doc.width,
          doc.height,
          isBg ? [rgba[0], rgba[1], rgba[2], 255] : undefined,
        );
      }
      compositeToCanvas(canvas, visible, doc.width, doc.height, zoom);
    };

    const repaint = (): void => {
      if (useCore) {
        void coreFlattenToCanvas(canvas, doc.width, doc.height, zoom).then((ok) => {
          if (!ok) repaintLocal();
        });
      } else {
        repaintLocal();
      }
    };

    repaint();

    const onDown = (e: PointerEvent): void => {
      if (tool !== 'brush') return;
      const p = mapEvent(e);
      if (!p || !doc.activeLayerId) return;
      canvas.setPointerCapture(e.pointerId);
      painting = true;
      residual = 0;
      last = p;
      useCore = isCorePaintAvailable();
      const layer = doc.layers[doc.activeLayerId];
      const color = hexToRgba(layer?.previewColor ?? '#e74c3c');
      if (useCore) {
        const brush: BrushSpec = {
          diameterPx: 24,
          hardness: 0.6,
          spacing: 0.25,
          flow: 0.85,
          color: [color[0], color[1], color[2], color[3]],
        };
        void coreBeginStroke(doc.activeLayerId, brush, 42).then((ok) => {
          if (!ok) {
            useCore = false;
            const surf = ensureLayerSurface(doc.activeLayerId!, doc.width, doc.height);
            stampDab(surf, p.x, p.y, 24 * (e.pressure || 1), 0.6, color, 0.85);
            repaintLocal();
            return;
          }
          coreQueueSample(p.x, p.y, e.pressure || 1);
          scheduleFlush();
          repaint();
        });
      } else {
        const surf = ensureLayerSurface(doc.activeLayerId, doc.width, doc.height);
        stampDab(surf, p.x, p.y, 24 * (e.pressure || 1), 0.6, color, 0.85);
        repaintLocal();
      }
      useSessionStore.getState().markDirty();
      useSessionStore
        .getState()
        .setStatusMessage(useCore ? 'Painting (core tiles)…' : 'Painting…');
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting || tool !== 'brush' || !last || !doc.activeLayerId) return;
      const p = mapEvent(e);
      if (!p) return;
      if (useCore) {
        coreQueueSample(p.x, p.y, e.pressure || 1);
        last = p;
        scheduleFlush();
        repaint();
        return;
      }
      const size = 24 * Math.max(0.15, e.pressure || 1);
      const step = size * 0.25;
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0) return;
      const ux = dx / dist;
      const uy = dy / dist;
      let progress = 0;
      let carry = residual;
      const surf = ensureLayerSurface(doc.activeLayerId, doc.width, doc.height);
      const layer = doc.layers[doc.activeLayerId];
      const color = hexToRgba(layer?.previewColor ?? '#e74c3c');
      while (progress < dist) {
        const need = step - carry;
        if (progress + need > dist + 1e-6) {
          carry += dist - progress;
          break;
        }
        progress += need;
        carry = 0;
        stampDab(surf, last.x + ux * progress, last.y + uy * progress, size, 0.6, color, 0.75);
      }
      residual = carry;
      last = p;
      repaint();
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting) return;
      painting = false;
      residual = 0;
      last = null;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (useCore) {
        void coreEndStroke().then(() => {
          repaint();
          useSessionStore.getState().setStatusMessage('Stroke committed (core tiles)');
        });
      } else {
        useSessionStore.getState().setStatusMessage('Stroke committed (local surface)');
      }
      useCore = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool, doc, doc.revision, doc.activeLayerId, doc.roots, doc.width, doc.height, zoom]);
}