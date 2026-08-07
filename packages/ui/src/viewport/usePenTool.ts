/**
 * Pen tool — **P3-12** live path: click anchors, Enter/double-click closes.
 * Core owns PathData; overlay is imperative 2D (Rule 2).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreSelectionBounds,
  coreSetWorkPathPolyline,
  coreWorkPathToSelection,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

let anchors: Array<{ x: number; y: number }> = [];

function drawOverlay(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  hover: { x: number; y: number } | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || anchors.length === 0) return;
  const dpr = window.devicePixelRatio || 1;
  const pad = 24 * dpr;
  const { scale, ox, oy } = fitDocumentScale(
    canvas.width,
    canvas.height,
    docW,
    docH,
    zoom,
    pad,
    panX,
    panY,
  );
  const toDevice = (p: { x: number; y: number }) => ({
    x: ox + p.x * scale,
    y: oy + p.y * scale,
  });
  ctx.save();
  ctx.strokeStyle = 'var(--psy-accent, #00e6ff)';
  ctx.fillStyle = 'var(--psy-accent, #00e6ff)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([4 * dpr, 3 * dpr]);
  ctx.beginPath();
  const first = toDevice(anchors[0]!);
  ctx.moveTo(first.x, first.y);
  for (let i = 1; i < anchors.length; i++) {
    const p = toDevice(anchors[i]!);
    ctx.lineTo(p.x, p.y);
  }
  if (hover) {
    const h = toDevice(hover);
    ctx.lineTo(h.x, h.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const a of anchors) {
    const p = toDevice(a);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3 * dpr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

async function closePath(): Promise<void> {
  if (anchors.length < 3 || !isCorePaintAvailable()) {
    useSessionStore.getState().setStatusMessage('Pen: need ≥3 anchors (Enter/dblclick to close)');
    return;
  }
  const coords: number[] = [];
  for (const a of anchors) {
    coords.push(a.x, a.y);
  }
  const ok = await coreSetWorkPathPolyline(coords, true);
  if (!ok) {
    useSessionStore.getState().setStatusMessage('Pen: work path failed');
    return;
  }
  const toSel = await coreWorkPathToSelection(0);
  if (toSel) {
    const b = await coreSelectionBounds();
    if (b?.has && b.bounds) {
      useSessionStore.getState().setSelection(b.bounds);
    }
  }
  useSessionStore
    .getState()
    .setStatusMessage(`Pen: closed path (${anchors.length} anchors) → selection`);
  anchors = [];
}

export function usePenTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const lastClick = useRef(0);

  useEffect(() => {
    if (tool !== 'pen') {
      anchors = [];
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const mapEvent = (e: PointerEvent): { x: number; y: number } | null => {
      if (width <= 0 || height <= 0) return null;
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

    const redraw = (hover: { x: number; y: number } | null): void => {
      // Caller must have basemap from last present; we only stroke rubber-band.
      // Full canvas redraw is owned by present — here we only overlay when anchors exist.
      if (anchors.length === 0) return;
      drawOverlay(canvas, width, height, zoom, panX, panY, hover);
    };

    const onDown = (e: PointerEvent): void => {
      const p = mapEvent(e);
      if (!p) return;
      const now = performance.now();
      if (now - lastClick.current < 350 && anchors.length >= 2) {
        lastClick.current = 0;
        void closePath().then(() => {
          // Refresh composite after path→selection
          void import('./corePaint.js').then(({ coreFlattenToCanvas }) => {
            void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
          });
        });
        return;
      }
      lastClick.current = now;
      anchors.push(p);
      useSessionStore
        .getState()
        .setStatusMessage(`Pen: ${anchors.length} anchors · Enter/dblclick to close`);
      redraw(null);
    };

    const onMove = (e: PointerEvent): void => {
      if (anchors.length === 0) return;
      const p = mapEvent(e);
      // Re-present basemap would wipe overlay — skip full flatten; rubber-band only.
      redraw(p);
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void closePath().then(() => {
          void import('./corePaint.js').then(({ coreFlattenToCanvas }) => {
            void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
          });
        });
      }
      if (e.key === 'Escape') {
        anchors = [];
        useSessionStore.getState().setStatusMessage('Pen: cleared');
        void import('./corePaint.js').then(({ coreFlattenToCanvas }) => {
          void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        });
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKey);
    useSessionStore.getState().setStatusMessage('Pen: click anchors · Enter/dblclick close');
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
      anchors = [];
    };
  }, [tool, width, height, zoom, panX, panY]);
}
