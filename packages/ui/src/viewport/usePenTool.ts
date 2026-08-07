/**
 * Pen tool — **P3-12** live path with click-drag Bézier handles.
 *
 * Click = corner anchor; click-drag = smooth (mirrored handles).
 * Rubber-band from basemap every frame (no stroke trails).
 * Enter / double-click closes → flatten cubics → work path → selection.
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
import { fitDocumentScale } from './paintSurface.js';

/** Absolute-handle cubic anchor (document space). */
export type PenAnchor = {
  x: number;
  y: number;
  /** Outgoing handle; equals (x,y) for corner. */
  outX: number;
  outY: number;
  /** Incoming handle; equals (x,y) for corner. */
  inX: number;
  inY: number;
};

let anchors: PenAnchor[] = [];
let basemap: HTMLCanvasElement | null = null;

function corner(x: number, y: number): PenAnchor {
  return { x, y, outX: x, outY: y, inX: x, inY: y };
}

/**
 * Flatten cubic Bézier to polyline (de Casteljau flatness) — mirrors core path.rs.
 * Exported for unit tests.
 */
export function flattenCubic(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  tol = 0.75,
): Array<[number, number]> {
  const out: Array<[number, number]> = [p0];
  const rec = (
    a: [number, number],
    b: [number, number],
    c: [number, number],
    d: [number, number],
    depth: number,
  ): void => {
    if (depth > 16) {
      out.push(d);
      return;
    }
    const dist = (p: [number, number], u: [number, number], v: [number, number]) => {
      const vx = v[0] - u[0];
      const vy = v[1] - u[1];
      const len2 = vx * vx + vy * vy;
      if (len2 < 1e-12) {
        const dx = p[0] - u[0];
        const dy = p[1] - u[1];
        return Math.hypot(dx, dy);
      }
      let t = ((p[0] - u[0]) * vx + (p[1] - u[1]) * vy) / len2;
      t = Math.max(0, Math.min(1, t));
      return Math.hypot(p[0] - (u[0] + t * vx), p[1] - (u[1] + t * vy));
    };
    if (dist(b, a, d) <= tol && dist(c, a, d) <= tol) {
      out.push(d);
      return;
    }
    const mid = (u: [number, number], v: [number, number]): [number, number] => [
      (u[0] + v[0]) * 0.5,
      (u[1] + v[1]) * 0.5,
    ];
    const p01 = mid(a, b);
    const p12 = mid(b, c);
    const p23 = mid(c, d);
    const p012 = mid(p01, p12);
    const p123 = mid(p12, p23);
    const p0123 = mid(p012, p123);
    rec(a, p01, p012, p0123, depth + 1);
    rec(p0123, p123, p23, d, depth + 1);
  };
  rec(p0, p1, p2, p3, 0);
  return out;
}

/** Flatten open/closed pen path to dense polyline for core work path. */
export function flattenPenAnchors(
  pts: readonly PenAnchor[],
  closed: boolean,
  tol = 0.75,
): number[] {
  if (pts.length === 0) return [];
  const n = pts.length;
  const segs = closed ? n : n - 1;
  const poly: Array<[number, number]> = [];
  for (let i = 0; i < segs; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const chunk = flattenCubic(
      [a.x, a.y],
      [a.outX, a.outY],
      [b.inX, b.inY],
      [b.x, b.y],
      tol,
    );
    if (poly.length > 0 && chunk.length > 0) chunk.shift();
    poly.push(...chunk);
  }
  const coords: number[] = [];
  for (const p of poly) coords.push(p[0], p[1]);
  return coords;
}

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
    const last = anchors[anchors.length - 1]!;
    const c1 = toD(last.outX, last.outY);
    // Rubber-band as line to hover (preview before next anchor)
    const h = toD(hover.x, hover.y);
    ctx.lineTo(h.x, h.y);
    void c1;
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Handles for current anchors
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
  if (anchors.length < 3 || !isCorePaintAvailable()) {
    useSessionStore
      .getState()
      .setStatusMessage('Pen: need ≥3 anchors (Enter / double-click to close)');
    return;
  }
  const n = anchors.length;
  const coords = flattenPenAnchors(anchors, true, 0.75);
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
  emitWorkPathChanged(`Work Path (${n} anchors)`);
  useSessionStore
    .getState()
    .setStatusMessage(
      `Pen: closed ${n}-point Bézier path (${coords.length / 2} samples) → selection`,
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
      anchors.push(corner(p.x, p.y));
      dragging.current = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      useSessionStore
        .getState()
        .setStatusMessage(
          `Pen: ${anchors.length} anchors · drag for curve · Enter/dbl-click close · Esc clear`,
        );
      redraw(canvas, width, height, zoom, panX, panY, null, null);
    };

    const onMove = (e: PointerEvent): void => {
      const p = mapEvent(e);
      if (dragging.current && anchors.length > 0 && p) {
        const a = anchors[anchors.length - 1]!;
        // Smooth: out handle = drag point; in handle = mirror through anchor.
        a.outX = p.x;
        a.outY = p.y;
        a.inX = a.x - (p.x - a.x);
        a.inY = a.y - (p.y - a.y);
        redraw(canvas, width, height, zoom, panX, panY, null, p);
        return;
      }
      if (anchors.length === 0) return;
      redraw(canvas, width, height, zoom, panX, panY, p, null);
    };

    const onUp = (e: PointerEvent): void => {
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
        void closePath(canvas, width, height, zoom, panX, panY);
      }
      if (e.key === 'Escape') {
        anchors = [];
        basemap = null;
        dragging.current = false;
        useSessionStore.getState().setStatusMessage('Pen: cleared');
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
      .setStatusMessage(
        'Pen: click anchors · drag for Bézier · Enter/dbl-click close · Esc clear',
      );
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      anchors = [];
      basemap = null;
      dragging.current = false;
    };
  }, [tool, width, height, zoom, panX, panY]);
}
