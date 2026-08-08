/**
 * Crop tool — drag rect, Enter commits CropPaintWorkspace, Esc cancels.
 * Reuses clampCrop + coreCropWorkspace.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { clampCrop } from '../tools/crop/index.js';
import {
  coreCropWorkspace,
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

export function useCropTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const setDocument = useSessionStore((s) => s.setDocument);
  const drag = useRef<{ x0: number; y0: number; x1: number; y1: number } | null>(
    null,
  );

  useEffect(() => {
    if (tool !== 'crop') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    useSessionStore
      .getState()
      .setStatusMessage('Crop: drag rect · Enter commit · Esc cancel');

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

    const strokeRect = (x0: number, y0: number, x1: number, y1: number): void => {
      if (!coreDocumentHasPixels()) return;
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
        preferDirty: false,
      }).then(() => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const dpr = window.devicePixelRatio || 1;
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
        const rx = Math.min(x0, x1);
        const ry = Math.min(y0, y1);
        const rw = Math.abs(x1 - x0);
        const rh = Math.abs(y1 - y0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const vx = ox + rx * scale;
        const vy = oy + ry * scale;
        const vw = rw * scale;
        const vh = rh * scale;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(0, 0, rect.width, vy);
        ctx.fillRect(0, vy + vh, rect.width, Math.max(0, rect.height - (vy + vh)));
        ctx.fillRect(0, vy, vx, vh);
        ctx.fillRect(vx + vw, vy, Math.max(0, rect.width - (vx + vw)), vh);
        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(vx + 0.5, vy + 0.5, vw, vh);
        ctx.setLineDash([]);
      });
    };

    const onDown = (e: PointerEvent): void => {
      const p = map(e);
      if (!p) return;
      e.preventDefault();
      drag.current = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!drag.current) return;
      const p = map(e);
      if (!p) return;
      drag.current = { ...drag.current, x1: p.x, y1: p.y };
      strokeRect(
        drag.current.x0,
        drag.current.y0,
        drag.current.x1,
        drag.current.y1,
      );
    };

    const onUp = (): void => {
      if (!drag.current) return;
      const d = drag.current;
      const rect = clampCrop(
        {
          x: Math.min(d.x0, d.x1),
          y: Math.min(d.y0, d.y1),
          width: Math.abs(d.x1 - d.x0),
          height: Math.abs(d.y1 - d.y0),
        },
        width,
        height,
      );
      useSessionStore.getState().setSelection({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      });
      strokeRect(rect.x, rect.y, rect.x + rect.width, rect.y + rect.height);
      useSessionStore
        .getState()
        .setStatusMessage(
          `Crop ${rect.width}×${rect.height} @ ${rect.x},${rect.y} · Enter · Esc`,
        );
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        drag.current = null;
        useSessionStore.getState().setSelection(null);
        if (coreDocumentHasPixels()) {
          void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
            preferDirty: false,
          });
        }
        useSessionStore.getState().setStatusMessage('Crop cancelled');
        return;
      }
      if (e.key !== 'Enter') return;
      const sel = useSessionStore.getState().selection;
      if (!sel || sel.width < 1 || !isCorePaintAvailable()) return;
      e.preventDefault();
      const rect = clampCrop(sel, width, height);
      void (async () => {
        const ok = await coreCropWorkspace(
          rect.x,
          rect.y,
          rect.width,
          rect.height,
        );
        if (!ok) {
          useSessionStore.getState().setStatusMessage('Crop failed');
          return;
        }
        const d = useSessionStore.getState().document;
        setDocument({
          ...d,
          width: rect.width,
          height: rect.height,
          revision: d.revision + 1,
          dirty: true,
        });
        useSessionStore.getState().setSelection(null);
        drag.current = null;
        const v = useSessionStore.getState().view;
        void coreFlattenToCanvas(
          canvas,
          rect.width,
          rect.height,
          v.zoom,
          v.panX,
          v.panY,
          { preferDirty: false },
        );
        useSessionStore
          .getState()
          .setStatusMessage(`Cropped to ${rect.width}×${rect.height}`);
      })();
    };

    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    globalThis.addEventListener('keydown', onKey);
    return () => {
      canvas.style.cursor = '';
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [tool, width, height, zoom, panX, panY, setDocument]);
}
