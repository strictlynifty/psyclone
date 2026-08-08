/**
 * Pen tool — **P3-12** live path with click-drag Bézier handles.
 *
 * Click = corner; drag = smooth. Enter/double-click closes → work path + selection.
 * Closed path is kept in pathSession for Direct Selection + stroke.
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
import { emitWorkPathChanged } from './pathEvents.js';
import {
  appendFreeformSample,
  clearDraft,
  commitPath,
  corner,
  flattenPenAnchors,
  getDraftAnchors,
  setDraftAnchors,
  smoothCurvatureHandles,
  type PenAnchor,
} from './pathSession.js';
import { fitDocumentScale } from './paintSurface.js';

// Re-export for existing tests
export type { PenAnchor } from './pathSession.js';
export { flattenCubic, flattenPenAnchors } from './pathSession.js';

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
  dragHandle: { x: number; y: number } | null,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (basemap) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(basemap, 0, 0);
  }
  const anchors = getDraftAnchors();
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
  const toD = (x: number, y: number) => ({
    x: ox + x * scale,
    y: oy + y * scale,
  });

  ctx.save();
  ctx.strokeStyle = '#00e6ff';
  ctx.fillStyle = '#00e6ff';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.beginPath();
  const a0 = anchors[0]!;
  const p0 = toD(a0.x, a0.y);
  ctx.moveTo(p0.x, p0.y);
  for (let i = 1; i < anchors.length; i++) {
    const prev = anchors[i - 1]!;
    const cur = anchors[i]!;
    const c1 = toD(prev.outX, prev.outY);
    const c2 = toD(cur.inX, cur.inY);
    const p = toD(cur.x, cur.y);
    ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p.x, p.y);
  }
  if (hover && anchors.length > 0) {
    const h = toD(hover.x, hover.y);
    ctx.lineTo(h.x, h.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  for (const a of anchors) {
    const p = toD(a.x, a.y);
    if (a.outX !== a.x || a.outY !== a.y) {
      const o = toD(a.outX, a.outY);
      const i = toD(a.inX, a.inY);
      ctx.strokeStyle = 'rgba(0,230,255,0.55)';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      ctx.moveTo(i.x, i.y);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(o.x, o.y);
      ctx.stroke();
      ctx.fillStyle = '#ffcc00';
      for (const h of [o, i]) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, 2.5 * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#00e6ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5 * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a0a0c';
    ctx.lineWidth = dpr;
    ctx.stroke();
  }
  if (dragHandle) {
    const h = toD(dragHandle.x, dragHandle.y);
    ctx.fillStyle = '#ffcc00';
    ctx.beginPath();
    ctx.arc(h.x, h.y, 3 * dpr, 0, Math.PI * 2);
    ctx.fill();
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
  const anchors = getDraftAnchors();
  if (anchors.length < 3 || !isCorePaintAvailable()) {
    useSessionStore
      .getState()
      .setStatusMessage('Pen: need ≥3 anchors (Enter / double-click to close)');
    return;
  }
  const n = anchors.length;
  const snapshot = anchors.map((a) => ({ ...a }));
  const coords = flattenPenAnchors(snapshot, true, 0.75);
  commitPath(snapshot, true);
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
  emitWorkPathChanged(`Work Path (${n} anchors)`);
  useSessionStore
    .getState()
    .setStatusMessage(
      `Pen: closed ${n}-point path · Direct Select (A) to edit · Paths ▸ Stroke`,
    );
}

export function usePenTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const lastClick = useRef(0);
  const dragging = useRef(false);
  const freeformResidual = useRef({ d: 0 });
  const freeformStroke = useRef(false);

  useEffect(() => {
    const isPenFamily =
      tool === 'pen' || tool === 'freeformPen' || tool === 'curvaturePen';
    if (!isPenFamily) {
      clearDraft();
      basemap = null;
      freeformStroke.current = false;
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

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
      if (!basemap) captureBasemap(canvas);

      // Freeform: drag to sample polyline (**P3-12**).
      if (tool === 'freeformPen') {
        freeformStroke.current = true;
        freeformResidual.current = { d: 0 };
        setDraftAnchors([corner(p.x, p.y)]);
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        useSessionStore
          .getState()
          .setStatusMessage('Freeform Pen: drag · release to close path');
        redraw(canvas, width, height, zoom, panX, panY, null, null);
        return;
      }

      const now = performance.now();
      if (now - lastClick.current < 350 && getDraftAnchors().length >= 2) {
        lastClick.current = 0;
        if (tool === 'curvaturePen') {
          setDraftAnchors(smoothCurvatureHandles(getDraftAnchors()));
        }
        void closePath(canvas, width, height, zoom, panX, panY);
        return;
      }
      lastClick.current = now;
      let next = [...getDraftAnchors(), corner(p.x, p.y)];
      if (tool === 'curvaturePen' && next.length >= 3) {
        next = smoothCurvatureHandles(next);
      }
      setDraftAnchors(next);
      dragging.current = tool === 'pen'; // curvature: click only
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      useSessionStore.getState().setStatusMessage(
        tool === 'curvaturePen'
          ? `Curvature: ${next.length} points · dbl-click/Enter close`
          : `Pen: ${next.length} anchors · drag for curve · Enter/dbl-click close`,
      );
      redraw(canvas, width, height, zoom, panX, panY, null, null);
    };

    const onMove = (e: PointerEvent): void => {
      const p = mapEvent(e);
      if (tool === 'freeformPen' && freeformStroke.current && p) {
        const next = appendFreeformSample(
          getDraftAnchors(),
          p.x,
          p.y,
          4,
          freeformResidual.current,
        );
        setDraftAnchors(next);
        redraw(canvas, width, height, zoom, panX, panY, null, null);
        return;
      }
      const anchors = getDraftAnchors();
      if (dragging.current && anchors.length > 0 && p && tool === 'pen') {
        const a = anchors[anchors.length - 1]!;
        a.outX = p.x;
        a.outY = p.y;
        a.inX = a.x - (p.x - a.x);
        a.inY = a.y - (p.y - a.y);
        setDraftAnchors([...anchors]);
        redraw(canvas, width, height, zoom, panX, panY, null, p);
        return;
      }
      if (anchors.length === 0) return;
      redraw(canvas, width, height, zoom, panX, panY, p, null);
    };

    const onUp = (e: PointerEvent): void => {
      if (tool === 'freeformPen' && freeformStroke.current) {
        freeformStroke.current = false;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        const n = getDraftAnchors().length;
        if (n >= 3) {
          void closePath(canvas, width, height, zoom, panX, panY);
        } else {
          clearDraft();
          useSessionStore
            .getState()
            .setStatusMessage('Freeform Pen: need longer stroke (≥3 samples)');
          void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        }
        return;
      }
      if (!dragging.current) return;
      dragging.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      redraw(canvas, width, height, zoom, panX, panY, null, null);
    };

    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (tool === 'curvaturePen') {
          setDraftAnchors(smoothCurvatureHandles(getDraftAnchors()));
        }
        void closePath(canvas, width, height, zoom, panX, panY);
      }
      if (e.key === 'Escape') {
        clearDraft();
        basemap = null;
        dragging.current = false;
        freeformStroke.current = false;
        useSessionStore.getState().setStatusMessage('Pen: draft cleared');
        void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
          if (ok) captureBasemap(canvas);
        });
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    useSessionStore
      .getState()
      .setStatusMessage('Pen: click anchors · drag Bézier · Enter/dbl-click close');
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      clearDraft();
      basemap = null;
      dragging.current = false;
    };
  }, [tool, width, height, zoom, panX, panY]);
}
