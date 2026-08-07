/**
 * Free Transform modal — **P2-27** scale + position of active paint layer.
 *
 * Enter via Ctrl+T or edit.freeTransform. Drag corner/edge handles; Enter commits,
 * Esc cancels. Uses TransformPaintLayer (nearest-neighbour resample).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  beginTransform,
  cancelModal,
  commitModal,
  finishModal,
  idleModal,
  type ModalSession,
} from '../modal/ModalSession.js';
import {
  applyHandleDelta,
  defaultTransform,
  handlePositions,
  type TransformHandle,
  type TransformState,
} from '../tools/transform/index.js';
import {
  coreDocumentHasPixels,
  coreFlattenToCanvas,
  coreLayerThumb,
  coreSetLayerVisible,
  coreTransformLayer,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

let basemap: HTMLCanvasElement | null = null;
let thumb: HTMLCanvasElement | null = null;
let modal: ModalSession = idleModal();
let active = false;

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function restoreBasemap(canvas: HTMLCanvasElement): void {
  if (!basemap) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(basemap, 0, 0);
}

function paintXform(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  t: TransformState,
): void {
  restoreBasemap(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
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
  if (thumb) {
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.drawImage(
      thumb,
      0,
      0,
      thumb.width,
      thumb.height,
      ox + t.x * scale,
      oy + t.y * scale,
      t.width * scale,
      t.height * scale,
    );
    ctx.restore();
  }
  // Box + handles
  const x = ox + t.x * scale;
  const y = oy + t.y * scale;
  const w = t.width * scale;
  const h = t.height * scale;
  ctx.save();
  ctx.strokeStyle = '#00e6ff';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
  const handles = handlePositions(t);
  for (const key of Object.keys(handles) as TransformHandle[]) {
    if (key === 'rotate' || key === 'center') continue;
    const p = handles[key]!;
    const hx = ox + p.x * scale;
    const hy = oy + p.y * scale;
    ctx.fillStyle = '#ffcc00';
    ctx.fillRect(hx - 4 * dpr, hy - 4 * dpr, 8 * dpr, 8 * dpr);
    ctx.strokeStyle = '#0a0a0c';
    ctx.lineWidth = dpr;
    ctx.strokeRect(hx - 4 * dpr, hy - 4 * dpr, 8 * dpr, 8 * dpr);
  }
  ctx.restore();
}

function hitHandle(
  t: TransformState,
  docX: number,
  docY: number,
  thr: number,
): TransformHandle | null {
  const handles = handlePositions(t);
  let best: TransformHandle | null = null;
  let bestD = thr * thr;
  for (const key of Object.keys(handles) as TransformHandle[]) {
    if (key === 'rotate' || key === 'center') continue;
    const p = handles[key]!;
    const d = (p.x - docX) ** 2 + (p.y - docY) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = key;
    }
  }
  return best;
}

export async function beginFreeTransformSession(): Promise<boolean> {
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas || !isCorePaintAvailable() || !coreDocumentHasPixels()) return false;
  const d = useSessionStore.getState().document;
  const layerId = d.activeLayerId;
  if (!layerId) return false;
  const v = useSessionStore.getState().view;
  await coreSetLayerVisible(layerId, false);
  await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
    preferDirty: false,
  });
  captureBasemap(canvas);
  await coreSetLayerVisible(layerId, true);
  const th = await coreLayerThumb(layerId, 256);
  if (th) {
    const c = document.createElement('canvas');
    c.width = th.width;
    c.height = th.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(th.pixels), th.width, th.height),
        0,
        0,
      );
      thumb = c;
    }
  }
  // Default bounds: full document (simple; tight bounds would need alpha scan).
  const t = defaultTransform({
    x: Math.floor(d.width * 0.1),
    y: Math.floor(d.height * 0.1),
    width: Math.floor(d.width * 0.8),
    height: Math.floor(d.height * 0.8),
  });
  modal = beginTransform();
  active = true;
  (globalThis as { __psyXform?: TransformState }).__psyXform = t;
  paintXform(canvas, d.width, d.height, v.zoom, v.panX, v.panY, t);
  useSessionStore
    .getState()
    .setStatusMessage('Free Transform: drag handles · Enter commit · Esc cancel');
  return true;
}

export function useFreeTransformTool(): void {
  const drag = useRef<{
    handle: TransformHandle;
    start: TransformState;
    px: number;
    py: number;
  } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        return;
      }
      // Ctrl+T begin
      if ((e.ctrlKey || e.metaKey) && (e.key === 't' || e.key === 'T') && !active) {
        e.preventDefault();
        void beginFreeTransformSession();
        return;
      }
      if (!active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        void endSession(false);
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        void endSession(true);
      }
    };

    const mapEvent = (
      e: PointerEvent,
      canvas: HTMLCanvasElement,
    ): { x: number; y: number } | null => {
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      if (d.width <= 0) return null;
      const rect = canvas.getBoundingClientRect();
      const { scale, ox, oy } = fitDocumentScale(
        rect.width,
        rect.height,
        d.width,
        d.height,
        v.zoom,
        24,
        v.panX,
        v.panY,
      );
      return {
        x: (e.clientX - rect.left - ox) / scale,
        y: (e.clientY - rect.top - oy) / scale,
      };
    };

    const onDown = (e: PointerEvent): void => {
      if (!active) return;
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!canvas) return;
      const t = (globalThis as { __psyXform?: TransformState }).__psyXform;
      if (!t) return;
      const p = mapEvent(e, canvas);
      if (!p) return;
      const h = hitHandle(t, p.x, p.y, 14);
      if (!h) return;
      e.preventDefault();
      drag.current = { handle: h, start: { ...t }, px: p.x, py: p.y };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (!active || !drag.current) return;
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!canvas) return;
      const p = mapEvent(e, canvas);
      if (!p) return;
      const { handle, start } = drag.current;
      const dx = p.x - drag.current.px;
      const dy = p.y - drag.current.py;
      const next = applyHandleDelta(start, handle, dx, dy, e.shiftKey || start.constrain);
      (globalThis as { __psyXform?: TransformState }).__psyXform = next;
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      paintXform(canvas, d.width, d.height, v.zoom, v.panX, v.panY, next);
    };

    const onUp = (e: PointerEvent): void => {
      if (!drag.current) return;
      drag.current = null;
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      try {
        canvas?.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    async function endSession(commit: boolean): Promise<void> {
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      const t = (globalThis as { __psyXform?: TransformState }).__psyXform;
      const layerId = d.activeLayerId;
      if (commit && t && layerId && canvas) {
        modal = commitModal(modal);
        const ok = await coreTransformLayer(
          layerId,
          Math.round(t.x),
          Math.round(t.y),
          Math.round(t.width),
          Math.round(t.height),
        );
        await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
          preferDirty: false,
        });
        useSessionStore.getState().markDirty();
        useSessionStore
          .getState()
          .setStatusMessage(ok ? 'Free Transform committed' : 'Free Transform failed');
      } else if (canvas) {
        modal = cancelModal(modal);
        await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
          preferDirty: false,
        });
        useSessionStore.getState().setStatusMessage('Free Transform cancelled');
      }
      modal = finishModal(modal);
      active = false;
      basemap = null;
      thumb = null;
      delete (globalThis as { __psyXform?: TransformState }).__psyXform;
    }

    window.addEventListener('keydown', onKey);
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    canvas?.addEventListener('pointerdown', onDown);
    canvas?.addEventListener('pointermove', onMove);
    canvas?.addEventListener('pointerup', onUp);
    canvas?.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      canvas?.removeEventListener('pointerdown', onDown);
      canvas?.removeEventListener('pointermove', onMove);
      canvas?.removeEventListener('pointerup', onUp);
      canvas?.removeEventListener('pointercancel', onUp);
      if (active) {
        active = false;
        basemap = null;
        thumb = null;
        modal = idleModal();
      }
    };
  }, []);
}
