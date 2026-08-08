/**
 * Direct Selection — **P3-12** path edit.
 *
 * Drag anchors of the last closed Pen path; Enter re-submits work path + selection.
 * Stroke path: Paths panel or Ctrl+Enter on this tool.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreFlattenToCanvas,
  coreLoadLayerPixels,
  coreSelectionBounds,
  coreSetWorkPathPolyline,
  coreWorkPathToSelection,
  isCorePaintAvailable,
} from './corePaint.js';
import { emitWorkPathChanged } from './pathEvents.js';
import {
  convertCommittedAnchor,
  deleteCommittedAnchor,
  distanceToPathSegments,
  flattenPenAnchors,
  getCommittedPath,
  hitTestAnchor,
  insertAnchorOnClosestSegment,
  rasterizeFillRgba,
  rasterizeStrokeRgba,
  updateCommittedAnchor,
} from './pathSession.js';
import { fitDocumentScale } from './paintSurface.js';

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 202, 227, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function redrawPath(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  selected: number,
): void {
  const path = getCommittedPath();
  if (!path) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Full flatten underneath is caller's job; we overlay path on current canvas.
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
  const toD = (x: number, y: number) => ({ x: ox + x * scale, y: oy + y * scale });
  const anchors = path.anchors;
  ctx.save();
  ctx.strokeStyle = '#00e6ff';
  ctx.lineWidth = Math.max(1, dpr);
  ctx.setLineDash([4 * dpr, 3 * dpr]);
  ctx.beginPath();
  if (anchors.length > 0) {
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
    if (path.closed && anchors.length > 1) {
      const prev = anchors[anchors.length - 1]!;
      const cur = anchors[0]!;
      const c1 = toD(prev.outX, prev.outY);
      const c2 = toD(cur.inX, cur.inY);
      const p = toD(cur.x, cur.y);
      ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p.x, p.y);
    }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  anchors.forEach((a, i) => {
    const p = toD(a.x, a.y);
    ctx.fillStyle = i === selected ? '#ffcc00' : '#00e6ff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, (i === selected ? 5 : 3.5) * dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0a0a0c';
    ctx.lineWidth = dpr;
    ctx.stroke();
  });
  ctx.restore();
}

/** Stroke committed path onto active layer (source-over). */
export async function strokeCommittedPath(
  strokeW = 3,
): Promise<boolean> {
  const path = getCommittedPath();
  if (!path || !isCorePaintAvailable()) return false;
  const d = useSessionStore.getState().document;
  const layerId = d.activeLayerId;
  if (!layerId) return false;
  const coords = flattenPenAnchors(path.anchors, path.closed, 0.75);
  const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
  const color = hexToRgba(fg);
  const baked = rasterizeStrokeRgba(coords, path.closed, strokeW, color);
  if (!baked) return false;
  // Clip to document
  const x = Math.max(0, baked.x);
  const y = Math.max(0, baked.y);
  // If baked.x negative, crop - simplify: skip if fully outside
  if (x >= d.width || y >= d.height) return false;
  let tw = baked.width;
  let th = baked.height;
  let px = baked.pixels;
  let sx = 0;
  let sy = 0;
  if (baked.x < 0) {
    sx = -baked.x;
    tw -= sx;
  }
  if (baked.y < 0) {
    sy = -baked.y;
    th -= sy;
  }
  tw = Math.min(tw, d.width - x);
  th = Math.min(th, d.height - y);
  if (tw < 1 || th < 1) return false;
  if (sx !== 0 || sy !== 0 || tw !== baked.width || th !== baked.height) {
    const cropped = new Uint8ClampedArray(tw * th * 4);
    for (let row = 0; row < th; row++) {
      for (let col = 0; col < tw; col++) {
        const si = ((row + sy) * baked.width + (col + sx)) * 4;
        const di = (row * tw + col) * 4;
        cropped[di] = baked.pixels[si]!;
        cropped[di + 1] = baked.pixels[si + 1]!;
        cropped[di + 2] = baked.pixels[si + 2]!;
        cropped[di + 3] = baked.pixels[si + 3]!;
      }
    }
    px = cropped;
  }
  return coreLoadLayerPixels(layerId, x, y, tw, th, px, { sourceOver: true });
}

/** Fill committed closed path onto active layer (source-over). */
export async function fillCommittedPath(): Promise<boolean> {
  const path = getCommittedPath();
  if (!path || path.anchors.length < 2 || !isCorePaintAvailable()) return false;
  const d = useSessionStore.getState().document;
  const layerId = d.activeLayerId;
  if (!layerId) return false;
  const coords = flattenPenAnchors(path.anchors, true, 0.75);
  const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
  const color = hexToRgba(fg);
  const baked = rasterizeFillRgba(coords, color);
  if (!baked) return false;
  const x = Math.max(0, baked.x);
  const y = Math.max(0, baked.y);
  if (x >= d.width || y >= d.height) return false;
  let tw = baked.width;
  let th = baked.height;
  let px = baked.pixels;
  let sx = 0;
  let sy = 0;
  if (baked.x < 0) {
    sx = -baked.x;
    tw -= sx;
  }
  if (baked.y < 0) {
    sy = -baked.y;
    th -= sy;
  }
  tw = Math.min(tw, d.width - x);
  th = Math.min(th, d.height - y);
  if (tw < 1 || th < 1) return false;
  if (sx !== 0 || sy !== 0 || tw !== baked.width || th !== baked.height) {
    const cropped = new Uint8ClampedArray(tw * th * 4);
    for (let row = 0; row < th; row++) {
      for (let col = 0; col < tw; col++) {
        const si = ((row + sy) * baked.width + (col + sx)) * 4;
        const di = (row * tw + col) * 4;
        cropped[di] = baked.pixels[si]!;
        cropped[di + 1] = baked.pixels[si + 1]!;
        cropped[di + 2] = baked.pixels[si + 2]!;
        cropped[di + 3] = baked.pixels[si + 3]!;
      }
    }
    px = cropped;
  }
  return coreLoadLayerPixels(layerId, x, y, tw, th, px, { sourceOver: true });
}

const PATH_EDIT_TOOLS = new Set([
  'pathSelect',
  'addAnchor',
  'deleteAnchor',
  'convertAnchor',
]);

export function usePathSelectTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const selected = useRef(-1);
  const dragging = useRef(false);

  useEffect(() => {
    if (!PATH_EDIT_TOOLS.has(tool)) return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const path = getCommittedPath();
    if (!path) {
      useSessionStore
        .getState()
        .setStatusMessage(`${tool}: no path — close a Pen path first`);
    } else {
      const hints: Record<string, string> = {
        pathSelect:
          'Direct Select: drag anchors · Enter update path · Ctrl+Enter stroke',
        addAnchor: 'Add Anchor: click near a segment to insert',
        deleteAnchor: 'Delete Anchor: click an anchor (min 2 remain)',
        convertAnchor: 'Convert Anchor: click to toggle corner ↔ smooth',
      };
      useSessionStore
        .getState()
        .setStatusMessage(hints[tool] ?? tool);
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
        if (ok) redrawPath(canvas, width, height, zoom, panX, panY, selected.current);
      });
    }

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

    const paintOverlay = (): void => {
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY).then((ok) => {
        if (ok) redrawPath(canvas, width, height, zoom, panX, panY, selected.current);
      });
    };

    const onDown = (e: PointerEvent): void => {
      const p = mapEvent(e);
      const pathNow = getCommittedPath();
      if (!p || !pathNow) return;
      e.preventDefault();
      const thr = 12 / Math.max(0.01, zoom);

      if (tool === 'addAnchor') {
        const d = distanceToPathSegments(
          pathNow.anchors,
          pathNow.closed,
          p.x,
          p.y,
        );
        if (d > thr * 1.5) {
          useSessionStore
            .getState()
            .setStatusMessage('Add Anchor: click closer to a segment');
          return;
        }
        const idx = insertAnchorOnClosestSegment(p.x, p.y, thr * 2);
        selected.current = idx;
        useSessionStore
          .getState()
          .setStatusMessage(
            idx >= 0
              ? `Add Anchor: inserted #${idx} · Enter to update work path`
              : 'Add Anchor: no segment hit',
          );
        paintOverlay();
        return;
      }

      if (tool === 'deleteAnchor') {
        const hit = hitTestAnchor(pathNow.anchors, p.x, p.y, thr);
        if (hit < 0) {
          useSessionStore.getState().setStatusMessage('Delete Anchor: miss');
          return;
        }
        const ok = deleteCommittedAnchor(hit);
        selected.current = -1;
        useSessionStore
          .getState()
          .setStatusMessage(
            ok
              ? `Delete Anchor: removed #${hit} · Enter to update work path`
              : 'Delete Anchor: need ≥3 anchors',
          );
        paintOverlay();
        return;
      }

      if (tool === 'convertAnchor') {
        const hit = hitTestAnchor(pathNow.anchors, p.x, p.y, thr);
        if (hit < 0) {
          useSessionStore.getState().setStatusMessage('Convert Anchor: miss');
          return;
        }
        const a = pathNow.anchors[hit]!;
        const isCorner =
          a.outX === a.x && a.outY === a.y && a.inX === a.x && a.inY === a.y;
        convertCommittedAnchor(hit, isCorner ? 'smooth' : 'corner');
        selected.current = hit;
        useSessionStore
          .getState()
          .setStatusMessage(
            `Convert Anchor: #${hit} → ${isCorner ? 'smooth' : 'corner'} · Enter to update`,
          );
        paintOverlay();
        return;
      }

      // pathSelect (default): drag anchors
      const hit = hitTestAnchor(pathNow.anchors, p.x, p.y, thr);
      selected.current = hit;
      dragging.current = hit >= 0;
      if (hit >= 0) {
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      paintOverlay();
    };

    const onMove = (e: PointerEvent): void => {
      if (tool !== 'pathSelect') return;
      if (!dragging.current || selected.current < 0) return;
      const p = mapEvent(e);
      if (!p) return;
      const pathNow = getCommittedPath();
      if (!pathNow) return;
      const a = pathNow.anchors[selected.current]!;
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      updateCommittedAnchor(selected.current, {
        x: p.x,
        y: p.y,
        outX: a.outX + dx,
        outY: a.outY + dy,
        inX: a.inX + dx,
        inY: a.inY + dy,
      });
      // Fast overlay without full flatten every move
      void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
        preferDirty: false,
      }).then((ok) => {
        if (ok) redrawPath(canvas, width, height, zoom, panX, panY, selected.current);
      });
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging.current) return;
      dragging.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };

    const commitWorkPath = async (): Promise<void> => {
      const pathNow = getCommittedPath();
      if (!pathNow || !isCorePaintAvailable()) return;
      const coords = flattenPenAnchors(pathNow.anchors, pathNow.closed, 0.75);
      const ok = await coreSetWorkPathPolyline(coords, pathNow.closed);
      if (ok) {
        await coreWorkPathToSelection(0);
        const b = await coreSelectionBounds();
        if (b?.has && b.bounds) {
          useSessionStore.getState().setSelection(b.bounds);
        }
        emitWorkPathChanged(`Work Path (${pathNow.anchors.length} anchors)`);
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY, {
          preferDirty: false,
        });
        redrawPath(canvas, width, height, zoom, panX, panY, selected.current);
        useSessionStore.getState().setStatusMessage('Direct Select: path updated');
      }
    };

    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        return;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void strokeCommittedPath(3).then(async (ok) => {
          if (ok) {
            await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
            useSessionStore.getState().markDirty();
            useSessionStore.getState().setStatusMessage('Path stroke applied (source-over)');
          } else {
            useSessionStore.getState().setStatusMessage('Path stroke failed');
          }
        });
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        void commitWorkPath();
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    window.addEventListener('keydown', onKey);
    canvas.style.cursor = 'default';
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      canvas.style.cursor = '';
    };
  }, [tool, width, height, zoom, panX, panY]);
}
