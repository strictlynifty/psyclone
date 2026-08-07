/**
 * Pointer paint binding for brush tool — stamps into paintSurface (not Zustand).
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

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
// It is reset only on stroke end (pointerup), never per move.
let residual = 0;
let last: { x: number; y: number } | null = null;
let painting = false;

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

    const repaint = (): void => {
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

    repaint();

    const onDown = (e: PointerEvent): void => {
      if (tool !== 'brush') return;
      const p = mapEvent(e);
      if (!p || !doc.activeLayerId) return;
      canvas.setPointerCapture(e.pointerId);
      painting = true;
      // New stroke: residual starts clean. Mid-stroke residual survives moves.
      residual = 0;
      last = p;
      const layer = doc.layers[doc.activeLayerId];
      const surf = ensureLayerSurface(doc.activeLayerId, doc.width, doc.height);
      const color = hexToRgba(layer?.previewColor ?? '#e74c3c');
      stampDab(surf, p.x, p.y, 24 * (e.pressure || 1), 0.6, color, 0.85);
      repaint();
      useSessionStore.getState().markDirty();
      useSessionStore.getState().setStatusMessage('Painting…');
    };

    const onMove = (e: PointerEvent): void => {
      if (!painting || tool !== 'brush' || !last || !doc.activeLayerId) return;
      const p = mapEvent(e);
      if (!p) return;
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
      useSessionStore.getState().setStatusMessage('Stroke committed (local surface)');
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
    };
  }, [tool, doc, doc.revision, doc.activeLayerId, doc.roots, doc.width, doc.height, zoom]);
}