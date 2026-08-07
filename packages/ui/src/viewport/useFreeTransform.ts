/**
 * Free Transform modal — **P2-27** scale + position + rotation of active layer.
 *
 * Ctrl+T / edit.freeTransform. Tight content bounds. Rotate handle above box.
 * Enter commits via TransformPaintLayer; Esc cancels.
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
  coreLayerContentBounds,
  coreLayerThumb,
  coreSetLayerVisible,
  coreSetSmartPlacementAndReeval,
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
  const cx = ox + (t.x + t.width / 2) * scale;
  const cy = oy + (t.y + t.height / 2) * scale;
  const rad = (t.rotationDeg * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);
  if (thumb) {
    ctx.globalAlpha = 0.95;
    ctx.drawImage(
      thumb,
      0,
      0,
      thumb.width,
      thumb.height,
      (-t.width / 2) * scale,
      (-t.height / 2) * scale,
      t.width * scale,
      t.height * scale,
    );
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = '#00e6ff';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([5 * dpr, 4 * dpr]);
  ctx.strokeRect(
    (-t.width / 2) * scale + 0.5,
    (-t.height / 2) * scale + 0.5,
    t.width * scale - 1,
    t.height * scale - 1,
  );
  ctx.setLineDash([]);
  // Local-space handles (before rotate)
  const local: Array<{ key: TransformHandle; lx: number; ly: number }> = [
    { key: 'nw', lx: -t.width / 2, ly: -t.height / 2 },
    { key: 'n', lx: 0, ly: -t.height / 2 },
    { key: 'ne', lx: t.width / 2, ly: -t.height / 2 },
    { key: 'e', lx: t.width / 2, ly: 0 },
    { key: 'se', lx: t.width / 2, ly: t.height / 2 },
    { key: 's', lx: 0, ly: t.height / 2 },
    { key: 'sw', lx: -t.width / 2, ly: t.height / 2 },
    { key: 'w', lx: -t.width / 2, ly: 0 },
    { key: 'rotate', lx: 0, ly: -t.height / 2 - 24 },
  ];
  for (const h of local) {
    const hx = h.lx * scale;
    const hy = h.ly * scale;
    if (h.key === 'rotate') {
      ctx.beginPath();
      ctx.moveTo(0, (-t.height / 2) * scale);
      ctx.lineTo(hx, hy);
      ctx.strokeStyle = '#00e6ff';
      ctx.stroke();
      ctx.fillStyle = '#ff88cc';
      ctx.beginPath();
      ctx.arc(hx, hy, 5 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0a0a0c';
      ctx.lineWidth = dpr;
      ctx.stroke();
    } else {
      ctx.fillStyle = '#ffcc00';
      ctx.fillRect(hx - 4 * dpr, hy - 4 * dpr, 8 * dpr, 8 * dpr);
      ctx.strokeStyle = '#0a0a0c';
      ctx.lineWidth = dpr;
      ctx.strokeRect(hx - 4 * dpr, hy - 4 * dpr, 8 * dpr, 8 * dpr);
    }
  }
  ctx.restore();
}

function hitHandle(
  t: TransformState,
  docX: number,
  docY: number,
  thr: number,
): TransformHandle | null {
  // Inverse-rotate point into local unrotated space.
  const cx = t.x + t.width / 2;
  const cy = t.y + t.height / 2;
  const rad = (-t.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = docX - cx;
  const dy = docY - cy;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const localPts: Array<{ key: TransformHandle; x: number; y: number }> = [
    { key: 'nw', x: -t.width / 2, y: -t.height / 2 },
    { key: 'n', x: 0, y: -t.height / 2 },
    { key: 'ne', x: t.width / 2, y: -t.height / 2 },
    { key: 'e', x: t.width / 2, y: 0 },
    { key: 'se', x: t.width / 2, y: t.height / 2 },
    { key: 's', x: 0, y: t.height / 2 },
    { key: 'sw', x: -t.width / 2, y: t.height / 2 },
    { key: 'w', x: -t.width / 2, y: 0 },
    { key: 'rotate', x: 0, y: -t.height / 2 - 24 },
  ];
  let best: TransformHandle | null = null;
  let bestD = thr * thr;
  for (const p of localPts) {
    const d = (p.x - lx) ** 2 + (p.y - ly) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = p.key;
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
  const bounds = await coreLayerContentBounds(layerId);
  const th = await coreLayerThumb(layerId, 256);
  if (th) {
    const c = document.createElement('canvas');
    c.width = th.width;
    c.height = th.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      try {
        ctx.putImageData(
          new ImageData(new Uint8ClampedArray(th.pixels), th.width, th.height),
          0,
          0,
        );
        thumb = c;
      } catch {
        thumb = null;
      }
    }
  }
  const t = defaultTransform(
    bounds ?? {
      x: Math.floor(d.width * 0.1),
      y: Math.floor(d.height * 0.1),
      width: Math.floor(d.width * 0.8),
      height: Math.floor(d.height * 0.8),
    },
  );
  modal = beginTransform();
  active = true;
  (globalThis as { __psyXform?: TransformState }).__psyXform = t;
  paintXform(canvas, d.width, d.height, v.zoom, v.panX, v.panY, t);
  useSessionStore
    .getState()
    .setStatusMessage(
      'Free Transform: scale · rotate (pink handle) · Enter commit · Esc cancel',
    );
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
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
        return;
      }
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
      const h = hitHandle(t, p.x, p.y, 16);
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
      let next: TransformState;
      if (handle === 'rotate') {
        const cx = start.x + start.width / 2;
        const cy = start.y + start.height / 2;
        const ang =
          (Math.atan2(p.y - cy, p.x - cx) * 180) / Math.PI + 90;
        next = { ...start, rotationDeg: ang };
      } else {
        // Deltas in unrotated local space for stable scale
        const rad = (-start.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const gdx = p.x - drag.current.px;
        const gdy = p.y - drag.current.py;
        const ldx = gdx * cos - gdy * sin;
        const ldy = gdx * sin + gdy * cos;
        next = applyHandleDelta(start, handle, ldx, ldy, e.shiftKey || start.constrain);
      }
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
        const layer = d.layers[layerId];
        const isSo = layer?.kind === 'smartObject';
        let ok = false;
        if (isSo && layer) {
          // Placement only — re-eval from retained source (P3-09).
          const filters = (layer.smartFilters ?? [])
            .filter((f) => f.enabled)
            .map((f) => ({ filter: f.filterType, param: f.param }));
          ok = await coreSetSmartPlacementAndReeval(
            layerId,
            t.x,
            t.y,
            t.width,
            t.height,
            t.rotationDeg,
            filters,
          );
          if (ok) {
            const cur = useSessionStore.getState().document;
            const L = cur.layers[layerId];
            if (L) {
              useSessionStore.getState().setDocument({
                ...cur,
                layers: {
                  ...cur.layers,
                  [layerId]: {
                    ...L,
                    smartPlacement: {
                      x: Math.round(t.x),
                      y: Math.round(t.y),
                      width: Math.round(t.width),
                      height: Math.round(t.height),
                      rotationDeg: t.rotationDeg,
                    },
                  },
                },
                revision: cur.revision + 1,
                dirty: true,
              });
            }
          }
        } else {
          ok = await coreTransformLayer(
            layerId,
            Math.round(t.x),
            Math.round(t.y),
            Math.round(t.width),
            Math.round(t.height),
            t.rotationDeg,
          );
        }
        await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
          preferDirty: false,
        });
        useSessionStore.getState().markDirty();
        useSessionStore
          .getState()
          .setStatusMessage(
            ok
              ? isSo
                ? `SO Free Transform · placement · ${Math.round(t.rotationDeg)}°`
                : `Free Transform committed · ${Math.round(t.rotationDeg)}°`
              : 'Free Transform failed',
          );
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
