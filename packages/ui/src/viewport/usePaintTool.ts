/**
 * Pointer paint binding for brush tool — **P2-24**.
 *
 * Prefers the core stroke path (BeginStroke / StrokeSamples / EndStroke → TileStore).
 * Falls back to local paintSurface when the core is unavailable (tests, failed boot).
 * Residual spacing carries across pointermove events (`06` §2.2).
 *
 * Performance: do **not** call FlattenRgba (full-canvas + base64) on every
 * pointermove — that was the web lag regression. Present is throttled mid-stroke
 * and always runs on pointerup.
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
let presentTimer: ReturnType<typeof setTimeout> | null = null;
let lastPresentMs = 0;
/** FG colour latched at pointerdown for the whole stroke (local + core). */
let strokeColor: [number, number, number, number] = [0, 202, 227, 255];

/**
 * Min gap between mid-stroke full flattens (ms). Pointerup always presents.
 * Web lag regression: base64 FlattenRgba is expensive — keep this high on web.
 */
const PRESENT_MIN_MS =
  typeof navigator !== 'undefined' && /Electron/i.test(navigator.userAgent)
    ? 100
    : 240; // web: FlattenRgba+base64 is expensive — keep mid-stroke sparse

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void coreFlushSamples();
  }, 4); // 03 §6.3 4 ms batch timer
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

    const presentCore = (force: boolean): void => {
      if (!useCore) {
        repaintLocal();
        return;
      }
      const now = performance.now();
      if (!force && now - lastPresentMs < PRESENT_MIN_MS) {
        if (presentTimer === null) {
          presentTimer = setTimeout(() => {
            presentTimer = null;
            presentCore(true);
          }, PRESENT_MIN_MS);
        }
        return;
      }
      lastPresentMs = now;
      // Mid-stroke: skip GPU LUT upload (extra texImage2D was a lag source).
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
        uploadGpu: force,
      }).then((ok) => {
        if (!ok) repaintLocal();
      });
    };

    // Initial paint only when effect binds — not on every revision.
    if (isCorePaintAvailable()) {
      useCore = true;
      presentCore(true);
      useCore = false;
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
      if (useCore) {
        const brushSpec = brushSpecFromOptions(
          liveOpts,
          [rgb[0], rgb[1], rgb[2]],
          erase,
        );
        const seed = (performance.now() * 1000) % 1_000_000_000;
        const pressure0 = e.pressure || 1;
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
          }
          pendingSamples = [];
          scheduleFlush();
          // No full flatten on down — wait for samples / end.
        });
      } else {
        strokeReady = true;
        const surf = ensureLayerSurface(activeLayerId, width, height);
        stampDab(
          surf,
          p.x,
          p.y,
          liveOpts.sizePx * (e.pressure || 1),
          liveOpts.hardness / 100,
          strokeColor,
          liveOpts.flow / 100,
          erase,
        );
        repaintLocal();
      }
      // Do not markDirty here — it used to bump revision and rebind this effect mid-stroke.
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
          return;
        }
        coreQueueSample(p.x, p.y, pressure);
        last = p;
        scheduleFlush();
        // Throttled present only — never full flatten every event.
        presentCore(false);
        return;
      }
      const opts = useSessionStore.getState().brush;
      const size = opts.sizePx * Math.max(0.15, pressure);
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
      // Same FG latched at pointerdown — never layer previewColor mid-stroke.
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
          opts.hardness / 100,
          strokeColor,
          opts.flow / 100,
          tool === 'eraser',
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
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      if (presentTimer !== null) {
        clearTimeout(presentTimer);
        presentTimer = null;
      }
      if (useCore) {
        void coreEndStroke().then(() => {
          presentCore(true);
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
      if (presentTimer !== null) {
        clearTimeout(presentTimer);
        presentTimer = null;
      }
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