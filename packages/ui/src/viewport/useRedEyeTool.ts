/**
 * Red Eye tool — click to desaturate red-dominant disks (**P3-22**).
 */

import { useEffect } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreRedEyeDabs,
  isCorePaintAvailable,
} from './corePaint.js';
import { getRedEyePupilScale, getRedEyeStrength } from './healSource.js';
import { fitDocumentScale } from './paintSurface.js';

export function useRedEyeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const brushSize = useSessionStore((s) => s.brush.sizePx);

  useEffect(() => {
    if (tool !== 'redEye') return;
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

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p || !activeLayerId || !isCorePaintAvailable()) return;
      const radius = Math.max(
        4,
        brushSize * 0.45 * getRedEyePupilScale(),
      );
      const strength = getRedEyeStrength();
      void coreRedEyeDabs(activeLayerId, [
        { x: p.x, y: p.y, radius, strength },
      ]).then((ok) => {
        if (!ok) {
          useSessionStore.getState().setStatusMessage('Red Eye failed');
          return;
        }
        if (coreDocumentHasPixels()) {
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
        }
        useSessionStore.getState().markDirty();
        useSessionStore
          .getState()
          .setStatusMessage(
            `Red Eye @ (${Math.floor(p.x)},${Math.floor(p.y)}) r=${Math.round(radius)} · ${Math.round(strength * 100)}%`,
          );
      });
    };

    canvas.addEventListener('pointerdown', onDown);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY, brushSize]);
}
