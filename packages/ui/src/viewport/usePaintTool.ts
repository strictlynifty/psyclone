/**
 * Pointer paint binding for brush tool — **P2-24**.
 *
 * Prefers the core stroke path (BeginStroke / StrokeSamples / EndStroke → TileStore).
 * Falls back to local paintSurface when the core is unavailable (tests, failed boot).
 * Residual spacing carries across pointermove events (`06` §2.2).
 *
 * Performance: **never** call FlattenRgba mid-stroke. Capture a basemap on
 * pointerdown, stamp a local stroke preview, and FlattenRgba only on pointerup.
 * That removes the web lag + “whole canvas flashes blue” race from async flattens.
 */

import { useEffect } from 'react';

import type { BrushSpec } from '@psyclone/shared-types';
import { useSessionStore, type BrushToolOptions } from '@psyclone/ui-state';

import {
  coreBeginStroke,
  coreEndStroke,
  coreFlattenToCanvas,
  coreFlushSamples,
  coreQueueSample,
  isCorePaintAvailable,
} from './corePaint.js';
import {
  compositeToCanvas,
  ensureLayerSurface,
  fitDocumentScale,
  stampDab,
  type LayerSurface,
} from './paintSurface.js';

function hexToRgba(
  hex: string | undefined,
  alpha = 255,
): [number, number, number, number] {
  const h = (hex ?? '#000000').replace('#', '');
  if (h.length !== 6) return [0, 0, 0, alpha];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

function brushSpecFromOptions(
  opts: BrushToolOptions,
  rgb: [number, number, number],
  erase: boolean,
): BrushSpec {
  const alpha = Math.round((opts.opacity / 100) * 255);
  return {
    diameterPx: opts.sizePx,
    hardness: opts.hardness / 100,
    spacing: 0.25,
    flow: opts.flow / 100,
    color: [rgb[0], rgb[1], rgb[2], alpha],
    erase,
  };
}

// Residual spacing carries across pointermove events within a stroke (06 §2.2).
// It is reset only on stroke end (pointerup), never per move. Local-path only;
// core StrokeEngine owns residual when using the worker path.
let residual = 0;
let last: { x: number; y: number } | null = null;
let painting = false;
let useCore = false;
/** True only after BeginStroke ack — buffers samples until then. */
let strokeReady = false;
let pendingSamples: Array<{ x: number; y: number; pressure: number }> = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
/** FG colour latched at pointerdown for the whole stroke (local + core). */
let strokeColor: [number, number, number, number] = [0, 202, 227, 255];
/** Snapshot of canvas before stroke (device pixels). Mid-stroke draw only. */
let basemap: HTMLCanvasElement | null = null;
/** Local dab preview for the open stroke (doc space). */
let previewSurf: LayerSurface | null = null;
let previewErase = false;
let previewHardness = 1;
let previewFlow = 1;
let previewSize = 20;

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void coreFlushSamples();
  }, 8); // slightly coarser batch — fewer worker posts mid-stroke
}

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (ctx) ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function clearPreview(docW: number, docH: number): void {
  previewSurf = {
    width: docW,
    height: docH,
    data: new Uint8ClampedArray(docW * docH * 4),
  };
}

/** Draw basemap + local stroke preview (no FlattenRgba). */
function presentPreview(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (basemap) {
    ctx.drawImage(basemap, 0, 0);
  }
  if (!previewSurf) return;
  const pad = 24 * dpr;
  const { ox, oy, dw, dh } = fitDocumentScale(
    canvas.width,
    canvas.height,
    docW,
    docH,
    zoom,
    pad,
    panX,
    panY,
  );
  const tmp = document.createElement('canvas');
  tmp.width = docW;
  tmp.height = docH;
  const tctx = tmp.getContext('2d');
  if (!tctx) return;
  tctx.putImageData(
    new ImageData(new Uint8ClampedArray(previewSurf.data), docW, docH),
    0,
    0,
  );
  ctx.drawImage(tmp, 0, 0, docW, docH, ox, oy, dw, dh);
}

function stampPreview(
  x: number,
  y: number,
  pressure: number,
): void {
  if (!previewSurf) return;
  const size = previewSize * Math.max(0.15, pressure);
  stampDab(
    previewSurf,
    x,
    y,
    size,
    previewHardness,
    strokeColor,
    previewFlow,
    previewErase,
  );
}

export function usePaintTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const roots = useSessionStore((s) => s.document.roots);
  const layers = useSessionStore((s) => s.document.layers);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  // Brush options: read live on down (do not rebind listeners when they change).
  const brush = useSessionStore((s) => s.brush);

  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const mapEvent = (e: PointerEvent): { x: number; y: number } | null => {
      if (width <= 0 || height <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const cssX = e.clientX - rect.left;
      const cssY = e.clientY - rect.top;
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
      const x = (cssX - ox) / scale;
      const y = (cssY - oy) / scale;
      if (x < 0 || y < 0 || x >= width || y >= height) return null;
      return { x, y };
    };

    const repaintLocal = (): void => {
      const visible = roots.filter((id) => layers[id]?.visible);
      for (const id of roots) {
        const layer = layers[id];
        if (!layer) continue;
        const isBg = id === roots[0];
        const rgba = hexToRgba(layer.previewColor);
        ensureLayerSurface(
          id,
          width,
          height,
          isBg ? [rgba[0], rgba[1], rgba[2], 255] : undefined,
        );
      }
      compositeToCanvas(canvas, visible, width, height, zoom, panX, panY);
    };

    const commitPresent = (): void => {
      if (useCore || isCorePaintAvailable()) {
        void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          uploadGpu: true,
        }).then((ok) => {
          if (!ok) repaintLocal();
        });
      } else {
        repaintLocal();
      }
    };

    // Initial paint only when effect binds — not on every revision.
    if (isCorePaintAvailable() && coreFlattenToCanvas) {
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
        if (!ok) repaintLocal();
      });
    } else {
      repaintLocal();
    }

    const onDown = (e: PointerEvent): void => {
      if (tool !== 'brush' && tool !== 'eraser' && tool !== 'pencil') return;
      const p = mapEvent(e);
      if (!p || !activeLayerId) return;
      canvas.setPointerCapture(e.pointerId);
      painting = true;
      residual = 0;
      last = p;
      strokeReady = false;
      pendingSamples = [];
      useCore = isCorePaintAvailable();
      const erase = tool === 'eraser';
      const opts = useSessionStore.getState().brush;
      const liveOpts =
        tool === 'pencil' ? { ...opts, hardness: 100 } : opts;
      // Brush colour is session foreground for the whole stroke (never layer swatch).
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      const rgb = hexToRgba(fg);
      strokeColor = hexToRgba(fg, Math.round((liveOpts.opacity / 100) * 255));
      previewErase = erase;
      previewHardness = liveOpts.hardness / 100;
      previewFlow = liveOpts.flow / 100;
      previewSize = liveOpts.sizePx;
      // Snapshot current composite for lag-free mid-stroke preview.
      captureBasemap(canvas);
      clearPreview(width, height);
      const pressure0 = e.pressure || 1;
      stampPreview(p.x, p.y, pressure0);
      presentPreview(canvas, width, height, zoom, panX, panY);

      if (useCore) {
        const brushSpec = brushSpecFromOptions(
          liveOpts,
          [rgb[0], rgb[1], rgb[2]],
          erase,
        );
        const seed = (performance.now() * 1000) % 1_000_000_000;
        void coreBeginStroke(activeLayerId, brushSpec, seed).then((ok) => {
          if (!painting) return;
          if (!ok) {
            useCore = false;
            strokeReady = true;
            const surf = ensureLayerSurface(activeLayerId, width, height);
            stampDab(
              surf,
              p.x,
              p.y,
              liveOpts.sizePx * pressure0,
              liveOpts.hardness / 100,
              strokeColor,
              liveOpts.flow / 100,
              erase,
            );
            for (const s of pendingSamples) {
              stampDab(
                surf,
                s.x,
                s.y,
                liveOpts.sizePx * s.pressure,
                liveOpts.hardness / 100,
                strokeColor,
                liveOpts.flow / 100,
                erase,
              );
            }
            pendingSamples = [];
            repaintLocal();
            return;
          }
          strokeReady = true;
          coreQueueSample(p.x, p.y, pressure0);
          for (const s of pendingSamples) {
            coreQueueSample(s.x, s.y, s.pressure);
            stampPreview(s.x, s.y, s.pressure);
          }
          pendingSamples = [];
          scheduleFlush();
          presentPreview(canvas, width, height, zoom, panX, panY);
        });
      } else {
        strokeReady = true;
        const surf = ensureLayerSurface(activeLayerId, width, height);
        stampDab(
          surf,
          p.x,
          p.y,
          liveOpts.sizePx * pressure0,
          liveOpts.hardness / 100,
          strokeColor,
          liveOpts.flow / 100,
          erase,
        );
        repaintLocal();
      }
      useSessionStore
        .getState()
        .setStatusMessage(
          useCore
            ? `${erase ? 'Erasing' : tool === 'pencil' ? 'Pencil' : 'Painting'}… size ${liveOpts.sizePx} hard ${liveOpts.hardness}%`
            : erase
              ? 'Erasing (local)…'
              : 'Painting (local)…',
        );
    };

    const onMove = (e: PointerEvent): void => {
      if (
        !painting ||
        (tool !== 'brush' && tool !== 'eraser' && tool !== 'pencil') ||
        !last ||
        !activeLayerId
      )
        return;
      const p = mapEvent(e);
      if (!p) return;
      const pressure = e.pressure || 1;
      if (useCore) {
        if (!strokeReady) {
          pendingSamples.push({ x: p.x, y: p.y, pressure });
          last = p;
          stampPreview(p.x, p.y, pressure);
          presentPreview(canvas, width, height, zoom, panX, panY);
          return;
        }
        coreQueueSample(p.x, p.y, pressure);
        // Local residual spacing for preview only (core has its own residual).
        const size = previewSize * Math.max(0.15, pressure);
        const step = size * 0.25;
        const dx = p.x - last.x;
        const dy = p.y - last.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0) {
          const ux = dx / dist;
          const uy = dy / dist;
          let progress = 0;
          let carry = residual;
          while (progress < dist) {
            const need = step - carry;
            if (progress + need > dist + 1e-6) {
              carry += dist - progress;
              break;
            }
            progress += need;
            carry = 0;
            stampPreview(last.x + ux * progress, last.y + uy * progress, pressure);
          }
          residual = carry;
        }
        last = p;
        scheduleFlush();
        // Local preview only — no FlattenRgba mid-stroke.
        presentPreview(canvas, width, height, zoom, panX, panY);
        return;
      }
      const size = previewSize * Math.max(0.15, pressure);
      const step = size * 0.25;
      const dx = p.x - last.x;
      const dy = p.y - last.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 0) return;
      const ux = dx / dist;
      const uy = dy / dist;
      let progress = 0;
      let carry = residual;
      const surf = ensureLayerSurface(activeLayerId, width, height);
      while (progress < dist) {
        const need = step - carry;
        if (progress + need > dist + 1e-6) {
          carry += dist - progress;
          break;
        }
        progress += need;
        carry = 0;
        stampDab(
          surf,
          last.x + ux * progress,
          last.y + uy * progress,
          size,
          previewHardness,
          strokeColor,
          previewFlow,
          previewErase,
        );
      }
      residual = carry;
      last = p;
      repaintLocal();
    };

    const onUp = (e: PointerEvent): void => {
      if (!painting) return;
      painting = false;
      residual = 0;
      last = null;
      strokeReady = false;
      pendingSamples = [];
      basemap = null;
      previewSurf = null;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (useCore) {
        void coreEndStroke().then(() => {
          commitPresent();
          useSessionStore.getState().setStatusMessage('Stroke committed (core tiles)');
          useSessionStore.getState().markDirty();
        });
      } else {
        useSessionStore.getState().setStatusMessage('Stroke committed (local surface)');
        useSessionStore.getState().markDirty();
      }
      useCore = false;
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      basemap = null;
      previewSurf = null;
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
    // Intentionally omit brush + doc.revision — rebinding mid-stroke was a lag/bug source.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- brush read live via getState
  }, [tool, activeLayerId, width, height, zoom, panX, panY, roots, layers]);

  // Keep brush in closure for status only; options read via getState on events.
  void brush;
}