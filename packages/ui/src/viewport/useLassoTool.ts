/**
 * Polygonal lasso — click points, Enter/double-click closes.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreSelectionBounds,
  coreSetSelectionPolygon,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

export function useLassoTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const pts = useRef<number[]>([]);

  useEffect(() => {
    if (tool !== 'lasso') {
      pts.current = [];
      return;
    }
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

    const close = (): void => {
      if (pts.current.length < 6 || !isCorePaintAvailable()) {
        pts.current = [];
        return;
      }
      const coords = pts.current.slice();
      pts.current = [];
      void coreSetSelectionPolygon(coords).then(async (ok) => {
        if (!ok) return;
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
          useSessionStore
            .getState()
            .setStatusMessage(
              `Lasso ${b.bounds.width}×${b.bounds.height} (${coords.length / 2} pts)`,
            );
        }
      });
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p) return;
      if (e.detail >= 2) {
        close();
        return;
      }
      pts.current.push(Math.floor(p.x), Math.floor(p.y));
      useSessionStore
        .getState()
        .setStatusMessage(
          `Lasso point ${pts.current.length / 2} · Enter/double-click to close`,
        );
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        close();
      }
      if (e.key === 'Escape') {
        pts.current = [];
        useSessionStore.getState().setStatusMessage('Lasso cancelled');
      }
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    globalThis.addEventListener('keydown', onKey);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
