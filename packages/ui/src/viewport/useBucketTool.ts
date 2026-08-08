/**
 * Paint bucket (flood fill) — click → FloodFillPaint on active layer.
 * Tolerance from session.bucket; colour from session.foregroundHex.
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreFloodFill,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';
import { bucketSettings } from './bucketSettings.js';
import { sampleScopeSettings } from './sampleScope.js';
import { wandSampleSize } from './wandSettings.js';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 0, 0];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function useBucketTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  useEffect(() => {
    if (tool !== 'bucket') return;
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
      const x = (e.clientX - rect.left - ox) / scale;
      const y = (e.clientY - rect.top - oy) / scale;
      if (x < 0 || y < 0 || x >= width || y >= height) return null;
      return { x, y };
    };

    const onDown = (e: PointerEvent): void => {
      if (!activeLayerId || !isCorePaintAvailable()) {
        useSessionStore
          .getState()
          .setStatusMessage('Paint bucket needs core + active layer');
        return;
      }
      const p = map(e);
      if (!p) return;
      e.preventDefault();
      const [r, g, b] = hexToRgb(useSessionStore.getState().foregroundHex);
      const tol = useSessionStore.getState().bucket.tolerance;
      const contiguous = bucketSettings.contiguous;
      const sampleAll = sampleScopeSettings.sampleAllLayers;
      const sampleSize = wandSampleSize();
      void coreFloodFill(
        activeLayerId,
        Math.floor(p.x),
        Math.floor(p.y),
        r,
        g,
        b,
        255,
        tol,
        contiguous,
        sampleAll,
        sampleSize,
      ).then((ok) => {
        if (ok && coreDocumentHasPixels()) {
          const d = useSessionStore.getState().document;
          const v = useSessionStore.getState().view;
          void coreFlattenToCanvas(
            canvas,
            d.width,
            d.height,
            v.zoom,
            v.panX,
            v.panY,
          );
          useSessionStore
            .getState()
            .setStatusMessage(
              `Bucket fill @ (${Math.floor(p.x)},${Math.floor(p.y)}) tol ${tol}` +
                (contiguous ? ' contiguous' : ' global') +
                (sampleAll ? ' · all layers' : ''),
            );
        } else {
          useSessionStore.getState().setStatusMessage('Paint bucket failed');
        }
      });
    };

    canvas.style.cursor = 'cell';
    canvas.addEventListener('pointerdown', onDown);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
