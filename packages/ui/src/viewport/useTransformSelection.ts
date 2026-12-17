/**
 * Transform Selection — **P3-21**.
 * Free-transform the active marquee (axis-aligned). Enter commits SetSelectionRect;
 * Esc cancels. No layer pixels mutated.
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
  selectionFromTransformBox,
  statusNothingToTransform,
  statusTransformSelectionCancelled,
  statusTransformSelectionCommitted,
  transformSelectionPreviewLabel,
} from '../tools/type/textWarp.js';
import {
  coreSelectionBounds,
  coreSetSelectionRect,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

let basemap: HTMLCanvasElement | null = null;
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

function getT(): TransformState | null {
  return (globalThis as { __psySelXform?: TransformState }).__psySelXform ?? null;
}

function setT(t: TransformState): void {
  (globalThis as unknown as { __psySelXform: TransformState }).__psySelXform = t;
}

function paintSelXform(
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
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 230, 255, 0.9)';
  ctx.fillStyle = 'rgba(0, 180, 255, 0.12)';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([6 * dpr, 4 * dpr]);
  const x = ox + t.x * scale;
  const y = oy + t.y * scale;
  const w = t.width * scale;
  const h = t.height * scale;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.setLineDash([]);
  const handles = handlePositions(t);
  ctx.fillStyle = '#00e6ff';
  for (const [id, hnd] of Object.entries(handles) as Array<
    [TransformHandle, { x: number; y: number }]
  >) {
    if (id === 'rotate' || id === 'center') continue;
    const hx = ox + hnd.x * scale;
    const hy = oy + hnd.y * scale;
    ctx.fillRect(hx - 3 * dpr, hy - 3 * dpr, 6 * dpr, 6 * dpr);
  }
  ctx.restore();
}

async function endSession(commit: boolean): Promise<void> {
  if (!active) return;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  const t = getT();
  const d = useSessionStore.getState().document;
  active = false;
  if (commit && t) {
    modal = commitModal(modal);
    const box = selectionFromTransformBox(t, d.width, d.height);
    const ok = await coreSetSelectionRect(box.x, box.y, box.width, box.height);
    if (ok) {
      useSessionStore.getState().setSelection(box);
      useSessionStore
        .getState()
        .setStatusMessage(statusTransformSelectionCommitted(box.width, box.height));
    } else {
      useSessionStore.getState().setStatusMessage('Transform Selection failed');
    }
  } else {
    modal = cancelModal(modal);
    useSessionStore.getState().setStatusMessage(statusTransformSelectionCancelled());
  }
  modal = finishModal(modal);
  if (canvas) restoreBasemap(canvas);
  basemap = null;
  delete (globalThis as { __psySelXform?: TransformState }).__psySelXform;
}

export async function beginTransformSelectionSession(): Promise<boolean> {
  if (active) return true;
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (!canvas || !isCorePaintAvailable()) {
    useSessionStore.getState().setStatusMessage(statusNothingToTransform());
    return false;
  }
  let bounds = useSessionStore.getState().selection;
  const coreB = await coreSelectionBounds();
  if (coreB?.has && coreB.bounds) bounds = coreB.bounds;
  if (!bounds || bounds.width < 1 || bounds.height < 1) {
    useSessionStore.getState().setStatusMessage(statusNothingToTransform());
    return false;
  }
  captureBasemap(canvas);
  const t = defaultTransform({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  });
  setT(t);
  modal = beginTransform();
  active = true;
  const d = useSessionStore.getState().document;
  const v = useSessionStore.getState().view;
  paintSelXform(canvas, d.width, d.height, v.zoom, v.panX, v.panY, t);
  useSessionStore
    .getState()
    .setStatusMessage(
      'Transform Selection · drag handles · Enter commit · Esc cancel',
    );
  return true;
}

export function useTransformSelectionTool(): void {
  const drag = useRef<{
    handle: TransformHandle | 'move';
    start: TransformState;
    sx: number;
    sy: number;
  } | null>(null);

  useEffect(() => {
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

    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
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

    const onDown = (e: PointerEvent): void => {
      if (!active) return;
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!canvas) return;
      const t = getT();
      if (!t) return;
      const p = mapEvent(e, canvas);
      if (!p) return;
      const handles = handlePositions(t);
      const v = useSessionStore.getState().view;
      let hitId: TransformHandle | 'move' = 'move';
      for (const [id, pos] of Object.entries(handles) as Array<
        [TransformHandle, { x: number; y: number }]
      >) {
        if (id === 'rotate' || id === 'center') continue;
        if (Math.hypot(pos.x - p.x, pos.y - p.y) < 10 / Math.max(0.25, v.zoom)) {
          hitId = id;
          break;
        }
      }
      drag.current = {
        handle: hitId,
        start: { ...t },
        sx: p.x,
        sy: p.y,
      };
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      e.preventDefault();
    };

    const onMove = (e: PointerEvent): void => {
      if (!active || !drag.current) return;
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      if (!canvas) return;
      const p = mapEvent(e, canvas);
      if (!p) return;
      const { handle, start, sx, sy } = drag.current;
      const dx = p.x - sx;
      const dy = p.y - sy;
      let next: TransformState;
      if (handle === 'move') {
        next = { ...start, x: start.x + dx, y: start.y + dy };
      } else {
        next = applyHandleDelta(start, handle, dx, dy, e.shiftKey);
      }
      setT(next);
      const d = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      paintSelXform(canvas, d.width, d.height, v.zoom, v.panX, v.panY, next);
      useSessionStore
        .getState()
        .setStatusMessage(
          transformSelectionPreviewLabel(
            next.width / Math.max(1, start.width),
            next.height / Math.max(1, start.height),
          ),
        );
    };

    const onUp = (): void => {
      drag.current = null;
    };

    window.addEventListener('keydown', onKey);
    // Capture phase so we win over paint tools while session active.
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerup', onUp, true);
      modal = idleModal();
    };
  }, []);
}
