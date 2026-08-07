/**
 * Gradient tool — drag line → ApplyGradientPaint (FG → transparent/white).
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreApplyGradient,
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

function hexToRgba(hex: string, a = 255): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 0, 0, a];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

export function useGradientTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  useEffect(() => {
    if (tool !== 'gradient') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    let dragging = false;
    let x0 = 0;
    let y0 = 0;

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
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      return { x, y };
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p || !activeLayerId) return;
      dragging = true;
      x0 = p.x;
      y0 = p.y;
      canvas.setPointerCapture(e.pointerId);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging || !activeLayerId) return;
      dragging = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      const p = map(e);
      if (!p || !isCorePaintAvailable()) return;
      const fg = hexToRgba(useSessionStore.getState().foregroundHex, 255);
      const bg: [number, number, number, number] = [255, 255, 255, 0];
      void coreApplyGradient(
        activeLayerId,
        x0,
        y0,
        p.x,
        p.y,
        fg,
        bg,
        e.shiftKey,
      ).then((ok) => {
        if (ok && coreDocumentHasPixels()) {
          const d = useSessionStore.getState().document;
          const v = useSessionStore.getState().view;
          void coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY);
          useSessionStore
            .getState()
            .setStatusMessage(
              e.shiftKey ? 'Radial gradient applied' : 'Linear gradient applied',
            );
        }
      });
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
