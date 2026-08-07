/**
 * Pen tool — **P3-12** live path: click anchors, Enter/double-click closes.
 * Rubber-band is redrawn from a basemap every frame (no stroke trails).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreFlattenToCanvas,
  coreSelectionBounds,
  coreSetWorkPathPolyline,
  coreWorkPathToSelection,
  invalidatePresent,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

let anchors: Array<{ x: number; y: number }> = [];
let basemap: HTMLCanvasElement | null = null;

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function redraw(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  hover: { x: number; y: number } | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Always restore basemap first — never accumulate dashed strokes.
  if (basemap) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(basemap, 0, 0);
  }
  if (anchors.length === 0) return;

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
  // Literal colours — CSS vars do not work in canvas strokeStyle.
  ctx.strokeStyle = '#00e6ff';
  ctx.fillStyle = '#00e6ff';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([5 * dpr, 4 * dpr]);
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
    ctx.arc(p.x, p.y, 3.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a0a0c';
    ctx.lineWidth = dpr;
    ctx.stroke();
    ctx.strokeStyle = '#00e6ff';
  }
  ctx.restore();
}

async function closePath(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
): Promise<void> {
  if (anchors.length < 3 || !isCorePaintAvailable()) {
    useSessionStore
      .getState()
      .setStatusMessage('Pen: need ≥3 anchors (Enter / double-click to close)');
    return;
  }
  const n = anchors.length;
  const coords: number[] = [];
  for (const a of anchors) coords.push(a.x, a.y);
  anchors = [];
  basemap = null;
  invalidatePresent();
  const ok = await coreSetWorkPathPolyline(coords, true);
  if (!ok) {
    useSessionStore.getState().setStatusMessage('Pen: work path failed');
    await coreFlattenToCanvas(canvas, docW, docH, zoom, panX, panY);
    return;
  }
  const toSel = await coreWorkPathToSelection(0);
  if (toSel) {
    const b = await coreSelectionBounds();
    if (b?.has && b.bounds) {
      useSessionStore.getState().setSelection(b.bounds);
    }
  }
  await coreFlattenToCanvas(canvas, docW, docH, zoom, panX, panY);
  captureBasemap(canvas);
  useSessionStore
    .getState()
    .setStatusMessage(`Pen: closed ${n}-point path → selection (ants)`);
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
      basemap = null;
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    // Fresh basemap when entering pen (async).
    void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
      if (ok) captureBasemap(canvas);
    });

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

    const onDown = (e: PointerEvent): void => {
      const p = mapEvent(e);
      if (!p) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastClick.current < 350 && anchors.length >= 2) {
        lastClick.current = 0;
        void closePath(canvas, width, height, zoom, panX, panY);
        return;
      }
      lastClick.current = now;
      if (!basemap) captureBasemap(canvas);
      anchors.push(p);
      useSessionStore
        .getState()
        .setStatusMessage(
          `Pen: ${anchors.length} anchors · Enter or double-click to close · Esc clear`,
        );
      redraw(canvas, width, height, zoom, panX, panY, null);
    };

    const onMove = (e: PointerEvent): void => {
      if (anchors.length === 0) return;
      const p = mapEvent(e);
      redraw(canvas, width, height, zoom, panX, panY, p);
    };

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void closePath(canvas, width, height, zoom, panX, panY);
      }
      if (e.key === 'Escape') {
        anchors = [];
        basemap = null;
        useSessionStore.getState().setStatusMessage('Pen: cleared');
        void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
          if (ok) captureBasemap(canvas);
        });
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    window.addEventListener('keydown', onKey);
    useSessionStore
      .getState()
      .setStatusMessage('Pen: click anchors · Enter/double-click close · Esc clear');
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
      anchors = [];
      basemap = null;
    };
  }, [tool, width, height, zoom, panX, panY]);
}
