/**
 * Pointer paint binding for brush tool — **P2-24**.
 *
 * Mid-stroke: basemap snapshot + local dab preview (never FlattenRgba).
 * Pointerup: EndStroke + FlattenRgba with generation guard.
 *
 * Stale FlattenRgba (boot, layer toggle, prior stroke) is invalidated on down
 * so it cannot flash solid blue over the live preview.
 */

import { useEffect } from 'react';

import type { BrushSpec } from '@psyclone/shared-types';
import { useSessionStore, type BrushToolOptions } from '@psyclone/ui-state';

import {
  coreBeginStroke,
  coreEndStroke,
  coreFlattenToCanvas,
  coreFlushSamples,
  corePaintExtraChannelDab,
  corePaintLayerMaskDab,
  coreQueueSample,
  getExtraChannelPaintId,
  getPaintTarget,
  invalidatePresent,
  isCorePaintAvailable,
} from './corePaint.js';
import {
  compositeToCanvas,
  ensureLayerSurface,
  fitDocumentScale,
  stampDab,
  type LayerSurface,
} from './paintSurface.js';
import { sampleLine } from '../tools/strokeLine.js';
import { pushRecentColor } from '../color/recentColors.js';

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

let residual = 0;
let last: { x: number; y: number } | null = null;
let painting = false;
let useCore = false;
let strokeReady = false;
let pendingSamples: Array<{ x: number; y: number; pressure: number }> = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let strokeColor: [number, number, number, number] = [0, 202, 227, 255];
let basemap: HTMLCanvasElement | null = null;
let previewSurf: LayerSurface | null = null;
let previewErase = false;
let previewHardness = 1;
let previewFlow = 1;
let previewSize = 20;
/** Serialize stroke commits so the next basemap is never half-committed. */
let commitChain: Promise<void> = Promise.resolve();
/** True when this stroke paints the user layer mask (not pixels). */
let maskStroke = false;
let maskErase = false;
let maskResidual = 0;
/** Shift+click straight-line anchor (end of last stroke on this layer). */
let lastStrokeEnd: { x: number; y: number; layerId: string } | null = null;

function scheduleFlush(): void {
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void coreFlushSamples();
  }, 8);
}

function captureBasemap(canvas: HTMLCanvasElement): boolean {
  if (canvas.width < 2 || canvas.height < 2) return false;
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return false;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
  return true;
}

function clearPreview(docW: number, docH: number): void {
  previewSurf = {
    width: docW,
    height: docH,
    data: new Uint8ClampedArray(docW * docH * 4),
  };
}

function presentPreview(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx || !basemap) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Always restore basemap first — never leave a partial/blue frame.
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(basemap, 0, 0);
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
  // Only blit non-empty stroke pixels via a temporary canvas with source-over.
  const tmp = document.createElement('canvas');
  tmp.width = docW;
  tmp.height = docH;
  const tctx = tmp.getContext('2d', { alpha: true });
  if (!tctx) return;
  tctx.clearRect(0, 0, docW, docH);
  tctx.putImageData(
    new ImageData(new Uint8ClampedArray(previewSurf.data), docW, docH),
    0,
    0,
  );
  ctx.drawImage(tmp, 0, 0, docW, docH, ox, oy, dw, dh);
}

function stampPreview(x: number, y: number, pressure: number): void {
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

function stampPreviewSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  pressure: number,
): void {
  const size = previewSize * Math.max(0.15, pressure);
  const step = Math.max(0.5, size * 0.25);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  if (dist <= 0) {
    stampPreview(x1, y1, pressure);
    return;
  }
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
    stampPreview(x0 + ux * progress, y0 + uy * progress, pressure);
  }
  residual = carry;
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
      // Only paper on background when falling back — never solid-fill Sky
      // (that was the solid-blue ghost composite).
      const visible = roots.filter((id) => layers[id]?.visible);
      for (let i = 0; i < roots.length; i++) {
        const id = roots[i]!;
        const layer = layers[id];
        if (!layer) continue;
        if (i === 0) {
          const rgba = hexToRgba(layer.previewColor);
          ensureLayerSurface(id, width, height, [rgba[0], rgba[1], rgba[2], 255]);
        } else {
          // Transparent empty surface — no solid colour fill.
          ensureLayerSurface(id, width, height);
        }
      }
      compositeToCanvas(canvas, visible, width, height, zoom, panX, panY);
    };

    const commitPresent = (): Promise<void> => {
      if (!isCorePaintAvailable()) {
        repaintLocal();
        return Promise.resolve();
      }
      return coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
        uploadGpu: true,
      }).then((ok) => {
        if (!ok) repaintLocal();
      });
    };

    // Idle present (effect bind only).
    if (isCorePaintAvailable()) {
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
        if (!ok && !painting) repaintLocal();
      });
    } else {
      repaintLocal();
    }

    const onDown = (e: PointerEvent): void => {
      if (tool !== 'brush' && tool !== 'eraser' && tool !== 'pencil') return;
      const p = mapEvent(e);
      if (!p || !activeLayerId) return;

      // Drop any in-flight FlattenRgba so it cannot paint over our basemap.
      invalidatePresent();

      const erase = tool === 'eraser';
      const opts = useSessionStore.getState().brush;
      const liveOpts =
        tool === 'pencil' ? { ...opts, hardness: 100 } : opts;
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      pushRecentColor(fg);
      const rgb = hexToRgba(fg);
      strokeColor = hexToRgba(fg, Math.round((liveOpts.opacity / 100) * 255));
      previewErase = erase;
      previewHardness = liveOpts.hardness / 100;
      previewFlow = liveOpts.flow / 100;
      previewSize = liveOpts.sizePx;
      useCore = isCorePaintAvailable();
      const target = getPaintTarget();
      const extraChId =
        target === 'extraChannel' ? getExtraChannelPaintId() : null;
      maskStroke = useCore && (target === 'mask' || !!extraChId);
      maskErase = erase;

      // Shift+click: straight line from last stroke end (same layer).
      if (
        e.shiftKey &&
        lastStrokeEnd &&
        lastStrokeEnd.layerId === activeLayerId &&
        !maskStroke
      ) {
        e.preventDefault();
        const spacing = Math.max(0.5, liveOpts.sizePx * 0.25);
        const pts = sampleLine(
          lastStrokeEnd.x,
          lastStrokeEnd.y,
          p.x,
          p.y,
          spacing,
        );
        void (async () => {
          if (useCore) {
            const brushSpec = brushSpecFromOptions(
              liveOpts,
              [rgb[0], rgb[1], rgb[2]],
              erase,
            );
            const seed = Math.floor(performance.now() * 1000) % 1_000_000_000;
            const ok = await coreBeginStroke(activeLayerId, brushSpec, seed);
            if (ok) {
              for (const q of pts) {
                coreQueueSample(q.x, q.y, 1);
              }
              await coreFlushSamples();
              await coreEndStroke();
              await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
                uploadGpu: true,
              });
            }
          } else {
            const surf = ensureLayerSurface(activeLayerId, width, height);
            for (const q of pts) {
              stampDab(
                surf,
                q.x,
                q.y,
                liveOpts.sizePx,
                liveOpts.hardness / 100,
                strokeColor,
                liveOpts.flow / 100,
                erase,
              );
            }
            // Local composite path (core unavailable).
            const d = useSessionStore.getState().document;
            const visible = d.roots.filter(
              (id) => d.layers[id]?.visible !== false,
            );
            compositeToCanvas(canvas, visible, width, height, zoom, panX, panY);
          }
          const from = lastStrokeEnd!;
          lastStrokeEnd = { x: p.x, y: p.y, layerId: activeLayerId };
          const len = Math.round(Math.hypot(p.x - from.x, p.y - from.y));
          useSessionStore
            .getState()
            .setStatusMessage(`Line ${pts.length} dabs · ${len}px`);
        })();
        return;
      }

      canvas.setPointerCapture(e.pointerId);
      painting = true;
      residual = 0;
      maskResidual = 0;
      last = p;
      strokeReady = false;
      pendingSamples = [];

      if (maskStroke) {
        // Mask / extra-channel paint: dabs only — no pixel BeginStroke.
        strokeReady = true;
        const pressure0 = e.pressure || 1;
        const r = (liveOpts.sizePx * Math.max(0.15, pressure0)) / 2;
        const value = maskErase ? 0 : 255;
        const extraId = getExtraChannelPaintId();
        if (extraId && getPaintTarget() === 'extraChannel') {
          void corePaintExtraChannelDab(extraId, p.x, p.y, r, value).then(
            () => {
              if (!painting) return;
              useSessionStore
                .getState()
                .setStatusMessage(
                  `${maskErase ? 'Channel erase' : 'Channel paint'} “${extraId}” · ${liveOpts.sizePx}px`,
                );
            },
          );
        } else {
          void corePaintLayerMaskDab(
            activeLayerId,
            p.x,
            p.y,
            r,
            value,
            liveOpts.hardness / 100,
            liveOpts.flow / 100,
          ).then(() => {
            if (!painting) return;
            void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
              uploadGpu: false,
            });
          });
          const layerName =
            useSessionStore.getState().document.layers[activeLayerId]?.name ??
            activeLayerId;
          useSessionStore
            .getState()
            .setStatusMessage(
              `${maskErase ? 'Mask hide' : 'Mask reveal'} on ${layerName} · ${liveOpts.sizePx}px`,
            );
        }
        return;
      }

      if (!captureBasemap(canvas)) {
        painting = false;
        return;
      }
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
        const seed = Math.floor(performance.now() * 1000) % 1_000_000_000;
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
            repaintLocal();
            return;
          }
          strokeReady = true;
          coreQueueSample(p.x, p.y, pressure0);
          for (const s of pendingSamples) {
            coreQueueSample(s.x, s.y, s.pressure);
            stampPreviewSegment(last!.x, last!.y, s.x, s.y, s.pressure);
            last = { x: s.x, y: s.y };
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
      const layerName =
        useSessionStore.getState().document.layers[activeLayerId]?.name ?? activeLayerId;
      useSessionStore
        .getState()
        .setStatusMessage(
          `${erase ? 'Erasing' : 'Painting'} on ${layerName} · ${liveOpts.sizePx}px`,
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
      if (maskStroke && useCore) {
        const opts = useSessionStore.getState().brush;
        const liveOpts =
          tool === 'pencil' ? { ...opts, hardness: 100 } : opts;
        const size = liveOpts.sizePx * Math.max(0.15, pressure);
        const step = Math.max(0.5, size * 0.25);
        const dx = p.x - last.x;
        const dy = p.y - last.y;
        const dist = Math.hypot(dx, dy);
        let d = maskResidual;
        const value = maskErase ? 0 : 255;
        const extraId =
          getPaintTarget() === 'extraChannel'
            ? getExtraChannelPaintId()
            : null;
        while (d + step <= dist) {
          d += step;
          const t = d / dist;
          const x = last.x + dx * t;
          const y = last.y + dy * t;
          if (extraId) {
            void corePaintExtraChannelDab(extraId, x, y, size / 2, value);
          } else {
            void corePaintLayerMaskDab(
              activeLayerId,
              x,
              y,
              size / 2,
              value,
              liveOpts.hardness / 100,
              liveOpts.flow / 100,
            );
          }
        }
        maskResidual = dist - d;
        last = p;
        if (!extraId) {
          void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
            uploadGpu: false,
          });
        }
        return;
      }
      if (useCore) {
        if (!strokeReady) {
          pendingSamples.push({ x: p.x, y: p.y, pressure });
          stampPreviewSegment(last.x, last.y, p.x, p.y, pressure);
          last = p;
          presentPreview(canvas, width, height, zoom, panX, panY);
          return;
        }
        coreQueueSample(p.x, p.y, pressure);
        stampPreviewSegment(last.x, last.y, p.x, p.y, pressure);
        last = p;
        scheduleFlush();
        presentPreview(canvas, width, height, zoom, panX, panY);
        return;
      }
      const size = previewSize * Math.max(0.15, pressure);
      const step = Math.max(0.5, size * 0.25);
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
      maskResidual = 0;
      // Anchor for next Shift+click straight line.
      if (last && activeLayerId && !maskStroke) {
        lastStrokeEnd = { x: last.x, y: last.y, layerId: activeLayerId };
      }
      last = null;
      strokeReady = false;
      pendingSamples = [];
      const wasMask = maskStroke;
      maskStroke = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (flushTimer !== null) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      const wasCore = useCore;
      useCore = false;
      basemap = null;
      previewSurf = null;

      if (wasMask && wasCore) {
        commitChain = commitChain.then(async () => {
          await commitPresent();
          useSessionStore.getState().setStatusMessage('Mask stroke committed');
          useSessionStore.getState().markDirty();
          try {
            const {
              journalCommit,
              loadJournal,
              maybeAutoCheckpoint,
            } = await import('../history/crashJournal.js');
            let j = journalCommit(
              loadJournal(),
              'mask-stroke',
              useSessionStore.getState().document.revision,
              { op: 'maskPaint' },
            );
            const { coreExportPsy } = await import('./corePaint.js');
            const psy = await coreExportPsy();
            j = maybeAutoCheckpoint(
              j,
              useSessionStore.getState().document.revision,
              psy,
              8,
            );
            void j;
          } catch {
            /* journal optional */
          }
        });
      } else if (wasCore) {
        // Chain commits so the next basemap is never taken mid-flatten.
        commitChain = commitChain.then(async () => {
          await coreEndStroke();
          // Allow this flatten (new gen from invalidatePresent was on down).
          await commitPresent();
          useSessionStore.getState().setStatusMessage('Stroke committed');
          useSessionStore.getState().markDirty();
          // Exit #9: leave journal dirty after stroke if not checkpointed.
          try {
            const {
              journalCommit,
              loadJournal,
              maybeAutoCheckpoint,
            } = await import('../history/crashJournal.js');
            let j = journalCommit(
              loadJournal(),
              'paint-stroke',
              useSessionStore.getState().document.revision,
              { op: 'paint' },
            );
            const { coreExportPsy } = await import('./corePaint.js');
            const psy = await coreExportPsy();
            j = maybeAutoCheckpoint(
              j,
              useSessionStore.getState().document.revision,
              psy,
              8,
            );
            void j;
          } catch {
            /* journal optional */
          }
        });
      } else {
        useSessionStore.getState().setStatusMessage('Stroke committed (local)');
        useSessionStore.getState().markDirty();
      }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- brush via getState
  }, [tool, activeLayerId, width, height, zoom, panX, panY, roots, layers]);

  void brush;
}
