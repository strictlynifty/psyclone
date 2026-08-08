/**
 * Marching ants host — **P2-16**.
 *
 * Draws on a **separate overlay canvas** so we never re-stroke the document
 * canvas every frame (that was a major web lag source). Contour is fetched
 * only when selection changes — not every frame.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import { listColorSamplers } from '../color/colorSamplers.js';
import {
  getCloneSamplePoint,
  getCloneShowOverlay,
} from './cloneSource.js';
import {
  coreExtraChannel,
  coreSelectionContour,
  getExtraChannelPaintId,
  getPaintTarget,
  isCorePaintAvailable,
} from './corePaint.js';
import { getHealSource } from './healSource.js';
import { drawAnts, type AntSegment } from './overlay/ants.js';
import { fitDocumentScale } from './paintSurface.js';
import { isQuickMaskOn } from './quickMask.js';

const OVERLAY_ID = 'psy-ants-overlay';

/** Cached A8 plane for active extra channel paint target. */
let extraChCache: {
  id: string;
  dirty: number;
  width: number;
  height: number;
  a8: Uint8Array;
  color: [number, number, number];
  /** Pre-baked coloured plane (dirty-rect: rebuild only when dirty changes). */
  baked: HTMLCanvasElement | null;
} | null = null;
let extraChFetch: Promise<void> | null = null;

function bakeExtraChannelPlane(ex: {
  width: number;
  height: number;
  a8: Uint8Array;
  color: [number, number, number];
}): HTMLCanvasElement | null {
  try {
    const off = document.createElement('canvas');
    off.width = ex.width;
    off.height = ex.height;
    const octx = off.getContext('2d');
    if (!octx) return null;
    const img = octx.createImageData(ex.width, ex.height);
    const [cr, cg, cb] = ex.color;
    const data = img.data;
    const n = ex.width * ex.height;
    for (let i = 0; i < n; i++) {
      const a = ex.a8[i] ?? 0;
      const o = i * 4;
      data[o] = cr;
      data[o + 1] = cg;
      data[o + 2] = cb;
      data[o + 3] = Math.round((a / 255) * 160);
    }
    octx.putImageData(img, 0, 0);
    return off;
  } catch {
    return null;
  }
}

function scheduleExtraChannelFetch(): void {
  const id =
    getPaintTarget() === 'extraChannel' ? getExtraChannelPaintId() : null;
  if (!id || !isCorePaintAvailable()) {
    extraChCache = null;
    return;
  }
  const g = globalThis as unknown as { __psyExtraChDirty?: number };
  const dirty = g.__psyExtraChDirty ?? 0;
  if (extraChCache && extraChCache.id === id && extraChCache.dirty === dirty) {
    // Ensure bake exists even if prior fetch set a8 without canvas.
    if (!extraChCache.baked && extraChCache.a8.length > 0) {
      extraChCache.baked = bakeExtraChannelPlane(extraChCache);
    }
    return;
  }
  if (extraChFetch) return;
  extraChFetch = coreExtraChannel(id)
    .then((ex) => {
      if (!ex) {
        extraChCache = null;
        return;
      }
      const entry = {
        id,
        dirty,
        width: ex.width,
        height: ex.height,
        a8: ex.a8,
        color: [ex.colorRgb[0], ex.colorRgb[1], ex.colorRgb[2]] as [
          number,
          number,
          number,
        ],
        baked: null as HTMLCanvasElement | null,
      };
      entry.baked = bakeExtraChannelPlane(entry);
      extraChCache = entry;
    })
    .finally(() => {
      extraChFetch = null;
    });
}

function ensureOverlay(docCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const parent = docCanvas.parentElement;
  let ov = document.getElementById(OVERLAY_ID) as HTMLCanvasElement | null;
  if (!ov) {
    ov = document.createElement('canvas');
    ov.id = OVERLAY_ID;
    ov.setAttribute('aria-hidden', 'true');
    ov.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;';
    if (parent) {
      const cs = getComputedStyle(parent);
      if (cs.position === 'static') parent.style.position = 'relative';
      parent.appendChild(ov);
    }
  }
  // Match device pixel size of document canvas
  if (ov.width !== docCanvas.width || ov.height !== docCanvas.height) {
    ov.width = docCanvas.width;
    ov.height = docCanvas.height;
  }
  return ov;
}

export function useMarchingAnts(): void {
  const selection = useSessionStore((s) => s.selection);
  const extrasVisible = useSessionStore((s) => s.extrasVisible);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const segsRef = useRef<AntSegment[]>([]);
  const phaseRef = useRef(0);
  const revRef = useRef(0);

  useEffect(() => {
    if (!extrasVisible || !selection || !isCorePaintAvailable()) {
      segsRef.current = [];
      const ov = document.getElementById(OVERLAY_ID) as HTMLCanvasElement | null;
      if (ov) {
        const ctx = ov.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, ov.width, ov.height);
      }
      return;
    }
    let cancelled = false;
    const gen = ++revRef.current;
    void coreSelectionContour().then((r) => {
      if (cancelled || gen !== revRef.current) return;
      if (!r || r.emptyWarning || r.segments.length < 4) {
        segsRef.current = [];
        return;
      }
      const flat = r.segments;
      const segs: AntSegment[] = [];
      for (let i = 0; i + 3 < flat.length; i += 4) {
        segs.push({
          x0: flat[i]!,
          y0: flat[i + 1]!,
          x1: flat[i + 2]!,
          y1: flat[i + 3]!,
        });
      }
      segsRef.current = segs;
    });
    return () => {
      cancelled = true;
    };
  }, [selection, width, height, extrasVisible]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    // Cap animation to ~20fps — ants do not need 60fps redraws.
    const FRAME_MS = 50;
    let acc = 0;

    const tick = (now: number): void => {
      raf = requestAnimationFrame(tick);
      if (!useSessionStore.getState().extrasVisible) {
        const ov = document.getElementById(OVERLAY_ID) as HTMLCanvasElement | null;
        if (ov) {
          const ctx = ov.getContext('2d');
          if (ctx) ctx.clearRect(0, 0, ov.width, ov.height);
        }
        return;
      }
      const dt = now - last;
      last = now;
      acc += dt;
      if (acc < FRAME_MS) return;
      acc = 0;

      const docCanvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!docCanvas) return;
      const ov = ensureOverlay(docCanvas);
      const ctx = ov.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, ov.width, ov.height);
      const dpr = window.devicePixelRatio || 1;
      const { scale, ox, oy } = fitDocumentScale(
        ov.width / dpr,
        ov.height / dpr,
        width,
        height,
        zoom,
        24,
        panX,
        panY,
      );
      // Quick Mask: full-frame ruby with selection AABB cut out (**P3-21**).
      // Approximates PS ruby-mask (outside protected); soft mask still uses ants.
      const sel = useSessionStore.getState().selection;
      if (isQuickMaskOn()) {
        const vx = ox;
        const vy = oy;
        const vw = width * scale;
        const vh = height * scale;
        ctx.fillStyle = 'rgba(255, 0, 64, 0.42)';
        ctx.fillRect(vx, vy, vw, vh);
        if (sel && sel.width > 0 && sel.height > 0) {
          ctx.clearRect(
            ox + sel.x * scale,
            oy + sel.y * scale,
            sel.width * scale,
            sel.height * scale,
          );
        }
      }
      // Active alpha/spot channel plane overlay (**P3-24**) — bake once per dirty stamp.
      scheduleExtraChannelFetch();
      const ex = extraChCache;
      if (
        ex &&
        ex.baked &&
        getPaintTarget() === 'extraChannel' &&
        getExtraChannelPaintId() === ex.id &&
        ex.width > 0 &&
        ex.height > 0
      ) {
        try {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(
            ex.baked,
            0,
            0,
            ex.width,
            ex.height,
            ox,
            oy,
            width * scale,
            height * scale,
          );
        } catch {
          /* overlay optional */
        }
      }

      // Colour Sampler pins (positions + RGB numbers from module — Rule 2).
      const pins = listColorSamplers();
      if (pins.length > 0) {
        ctx.save();
        for (let i = 0; i < pins.length; i++) {
          const s = pins[i]!;
          const vx = ox + s.x * scale;
          const vy = oy + s.y * scale;
          const r = 6 * dpr;
          ctx.strokeStyle = 'rgba(255,255,0,0.95)';
          ctx.fillStyle = `rgb(${s.r},${s.g},${s.b})`;
          ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath();
          ctx.arc(vx, vy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(0,0,0,0.75)';
          ctx.font = `${10 * dpr}px sans-serif`;
          ctx.fillText(String(i + 1), vx + r + 2 * dpr, vy + 3 * dpr);
        }
        ctx.restore();
      }

      // Clone Stamp sample crosshair (cyan) when overlay enabled.
      if (getCloneShowOverlay()) {
        const cs = getCloneSamplePoint();
        if (cs) {
          const vx = ox + cs.x * scale;
          const vy = oy + cs.y * scale;
          const arm = 8 * dpr;
          ctx.save();
          ctx.strokeStyle = 'rgba(0, 220, 255, 0.95)';
          ctx.lineWidth = 1.5 * dpr;
          ctx.beginPath();
          ctx.moveTo(vx - arm, vy);
          ctx.lineTo(vx + arm, vy);
          ctx.moveTo(vx, vy - arm);
          ctx.lineTo(vx, vy + arm);
          ctx.stroke();
          ctx.restore();
        }
      }
      // Heal source crosshair (magenta).
      const hs = getHealSource();
      if (hs) {
        const vx = ox + hs.x * scale;
        const vy = oy + hs.y * scale;
        const arm = 8 * dpr;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 80, 220, 0.95)';
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.moveTo(vx - arm, vy);
        ctx.lineTo(vx + arm, vy);
        ctx.moveTo(vx, vy - arm);
        ctx.lineTo(vx, vy + arm);
        ctx.stroke();
        ctx.restore();
      }

      if (segsRef.current.length === 0) return;

      phaseRef.current = (phaseRef.current + 1.2) % 16;
      const viewSegs = segsRef.current.map((s) => ({
        x0: ox + s.x0 * scale,
        y0: oy + s.y0 * scale,
        x1: ox + s.x1 * scale,
        y1: oy + s.y1 * scale,
      }));
      // Dim ants when quick mask is on (ruby carries the selection read).
      if (isQuickMaskOn()) {
        ctx.globalAlpha = 0.35;
        drawAnts(ctx, viewSegs, phaseRef.current, dpr);
        ctx.globalAlpha = 1;
      } else {
        drawAnts(ctx, viewSegs, phaseRef.current, dpr);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [width, height, zoom, panX, panY, selection]);
}
