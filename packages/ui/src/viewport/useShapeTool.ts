/**
 * Shape tool — drag rect/ellipse/line → new paint layer (**P3-13**).
 * Geometry is rasterized client-side then loaded as tiles (core owns pixels).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  rasterizeShape,
  type ShapeKind,
} from '../tools/shape/shapeRaster.js';
import {
  isShapeToolId,
  shapeKindFromToolId,
} from '../tools/shapeToolIds.js';
import {
  coreClearLayerRect,
  coreEnsureLayer,
  coreFlattenToCanvas,
  coreLayerContentBounds,
  coreLoadLayerPixels,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

/** Shared with options bar. */
export const shapeToolSettings = {
  kind: 'rect' as ShapeKind,
  fill: true,
  stroke: true,
  strokeWidth: 2,
  dash: false,
  cornerRadius: 0,
  /** P3-13 stroke options */
  cap: 'butt' as 'butt' | 'round' | 'square',
  join: 'miter' as 'miter' | 'round' | 'bevel',
  align: 'center' as 'center' | 'inside' | 'outside',
};

/** Re-edit: commit replaces this layer instead of addLayer. */
let pendingShapeReeditId: string | null = null;

export function shapeReeditSessionFromMeta(
  layerId: string,
  meta: {
    shapeKind: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fill: boolean;
    stroke: boolean;
    strokeWidth?: number;
    strokeCap?: 'butt' | 'round' | 'square';
    strokeJoin?: 'miter' | 'round' | 'bevel';
    strokeAlign?: 'center' | 'inside' | 'outside';
    dash?: boolean;
  },
): {
  layerId: string;
  kind: ShapeKind;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  fill: boolean;
  stroke: boolean;
  strokeWidth?: number;
  strokeCap?: 'butt' | 'round' | 'square';
  strokeJoin?: 'miter' | 'round' | 'bevel';
  strokeAlign?: 'center' | 'inside' | 'outside';
  dash?: boolean;
} {
  const kind = (
    ['rect', 'ellipse', 'polygon', 'line'].includes(meta.shapeKind)
      ? meta.shapeKind
      : 'rect'
  ) as ShapeKind;
  return {
    layerId,
    kind,
    x0: meta.x,
    y0: meta.y,
    x1: meta.x + meta.width,
    y1: meta.y + meta.height,
    fill: meta.fill,
    stroke: meta.stroke,
    strokeWidth: meta.strokeWidth,
    strokeCap: meta.strokeCap,
    strokeJoin: meta.strokeJoin,
    strokeAlign: meta.strokeAlign,
    dash: meta.dash,
  };
}

/**
 * Re-edit live shape layer from `shapeMeta` (**P3-13**).
 * Clears baked tiles, restores tool settings, switches to Shape tool.
 * Next drag commits onto the same layer id.
 */
export async function beginShapeReedit(layerId: string): Promise<boolean> {
  const d = useSessionStore.getState().document;
  const L = d.layers[layerId];
  if (!L || L.kind !== 'shape' || !L.shapeMeta) {
    useSessionStore
      .getState()
      .setStatusMessage('Shape re-edit: need a live shape layer (kind=shape + meta)');
    return false;
  }
  const meta = L.shapeMeta;
  const seed = shapeReeditSessionFromMeta(layerId, meta);
  if (isCorePaintAvailable()) {
    const bounds = await coreLayerContentBounds(layerId);
    if (bounds && bounds.width > 0) {
      await coreClearLayerRect(layerId, bounds.x, bounds.y, bounds.width, bounds.height);
    } else {
      await coreClearLayerRect(
        layerId,
        Math.floor(meta.x),
        Math.floor(meta.y),
        Math.max(1, Math.ceil(meta.width)),
        Math.max(1, Math.ceil(meta.height)),
      );
    }
  }
  shapeToolSettings.kind = seed.kind;
  shapeToolSettings.fill = seed.fill;
  shapeToolSettings.stroke = seed.stroke;
  if (seed.strokeWidth !== undefined) {
    shapeToolSettings.strokeWidth = seed.strokeWidth;
  }
  if (seed.strokeCap) shapeToolSettings.cap = seed.strokeCap;
  if (seed.strokeJoin) shapeToolSettings.join = seed.strokeJoin;
  if (seed.strokeAlign) shapeToolSettings.align = seed.strokeAlign;
  if (seed.dash !== undefined) shapeToolSettings.dash = seed.dash;
  pendingShapeReeditId = layerId;
  useSessionStore.getState().setActiveLayer(layerId);
  useSessionStore.getState().setActiveTool('shape');
  const canvas = document.querySelector<HTMLCanvasElement>(
    '[data-testid="document-canvas"]',
  );
  if (canvas) {
    const v = useSessionStore.getState().view;
    await coreFlattenToCanvas(canvas, d.width, d.height, v.zoom, v.panX, v.panY, {
      preferDirty: false,
    });
  }
  useSessionStore
    .getState()
    .setStatusMessage(
      `Shape re-edit ${seed.kind} · drag new geometry · release recommits same layer`,
    );
  return true;
}

function takePendingShapeReedit(): string | null {
  const id = pendingShapeReeditId;
  // Keep id until commit so multiple previews still target the layer;
  // cleared on successful commit or tool leave.
  return id;
}

export function clearPendingShapeReedit(): void {
  pendingShapeReeditId = null;
}

export function useShapeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);

  const dragging = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const basemap = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isShapeToolId(tool)) {
      dragging.current = false;
      start.current = null;
      basemap.current = null;
      // Leaving shape without commit: drop re-edit target (like type tool).
      if (pendingShapeReeditId) {
        clearPendingShapeReedit();
      }
      return;
    }
    // Toolbar flyout member sets kind (`02` Shape slot).
    shapeToolSettings.kind = shapeKindFromToolId(tool);
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    const reedit = takePendingShapeReedit();
    useSessionStore
      .getState()
      .setStatusMessage(
        reedit
          ? `Shape re-edit (${shapeToolSettings.kind}): drag · Shift constrains · release recommits`
          : `Shape (${shapeToolSettings.kind}): drag · Shift constrains · release commits layer · dbl-click shape to re-edit`,
      );

    const map = (e: PointerEvent): { x: number; y: number } | null => {
      if (width < 1 || height < 1) return null;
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
      return {
        x: (e.clientX - rect.left - ox) / scale,
        y: (e.clientY - rect.top - oy) / scale,
      };
    };

    const capture = (): void => {
      const snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      const ctx = snap.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(canvas, 0, 0);
      basemap.current = snap;
    };

    const restore = (): void => {
      if (!basemap.current) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(basemap.current, 0, 0);
    };

    const preview = (x0: number, y0: number, x1: number, y1: number): void => {
      restore();
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = window.devicePixelRatio || 1;
      const pad = 24 * dpr;
      const { scale, ox, oy } = fitDocumentScale(
        canvas.width,
        canvas.height,
        width,
        height,
        zoom,
        pad,
        panX,
        panY,
      );
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      ctx.save();
      ctx.strokeStyle = fg;
      ctx.fillStyle = fg + '55';
      let lw = Math.max(1, shapeToolSettings.strokeWidth * scale);
      if (shapeToolSettings.align === 'inside') lw = Math.max(1, lw * 0.5);
      if (shapeToolSettings.align === 'outside') lw = Math.max(1, lw * 1.5);
      ctx.lineWidth = lw;
      ctx.lineCap = shapeToolSettings.cap;
      ctx.lineJoin = shapeToolSettings.join;
      if (shapeToolSettings.dash) {
        ctx.setLineDash([6 * dpr, 4 * dpr]);
      } else {
        ctx.setLineDash([]);
      }
      const lx0 = ox + x0 * scale;
      const ly0 = oy + y0 * scale;
      const lx1 = ox + x1 * scale;
      const ly1 = oy + y1 * scale;
      ctx.beginPath();
      if (shapeToolSettings.kind === 'line') {
        ctx.moveTo(lx0, ly0);
        ctx.lineTo(lx1, ly1);
        ctx.stroke();
      } else if (shapeToolSettings.kind === 'ellipse') {
        const cx = (lx0 + lx1) / 2;
        const cy = (ly0 + ly1) / 2;
        const rx = Math.abs(lx1 - lx0) / 2;
        const ry = Math.abs(ly1 - ly0) / 2;
        ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
        if (shapeToolSettings.fill) ctx.fill();
        if (shapeToolSettings.stroke) ctx.stroke();
      } else if (shapeToolSettings.kind === 'polygon') {
        const cx = (lx0 + lx1) / 2;
        const cy = (ly0 + ly1) / 2;
        const radius =
          Math.max(0.5, Math.min(Math.abs(lx1 - lx0), Math.abs(ly1 - ly0)) / 2);
        const sides = 6;
        ctx.beginPath();
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          const px = cx + radius * Math.cos(a);
          const py = cy + radius * Math.sin(a);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        if (shapeToolSettings.fill) ctx.fill();
        if (shapeToolSettings.stroke) ctx.stroke();
      } else {
        const rl = Math.min(lx0, lx1);
        const rt = Math.min(ly0, ly1);
        const rw = Math.abs(lx1 - lx0);
        const rh = Math.abs(ly1 - ly0);
        if (shapeToolSettings.fill) ctx.fillRect(rl, rt, rw, rh);
        if (shapeToolSettings.stroke) ctx.strokeRect(rl + 0.5, rt + 0.5, rw, rh);
      }
      ctx.restore();
    };

    const onDown = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      const p = map(e);
      if (!p || !isCorePaintAvailable()) return;
      dragging.current = true;
      start.current = p;
      capture();
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e: PointerEvent): void => {
      if (!dragging.current || !start.current) return;
      const p = map(e);
      if (!p) return;
      let x1 = p.x;
      let y1 = p.y;
      if (e.shiftKey && shapeToolSettings.kind !== 'line') {
        const dx = x1 - start.current.x;
        const dy = y1 - start.current.y;
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        x1 = start.current.x + Math.sign(dx || 1) * s;
        y1 = start.current.y + Math.sign(dy || 1) * s;
      }
      preview(start.current.x, start.current.y, x1, y1);
    };

    const onUp = (e: PointerEvent): void => {
      if (!dragging.current || !start.current) return;
      dragging.current = false;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* */
      }
      const p = map(e) ?? start.current;
      let x1 = p.x;
      let y1 = p.y;
      if (e.shiftKey && shapeToolSettings.kind !== 'line') {
        const dx = x1 - start.current.x;
        const dy = y1 - start.current.y;
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        x1 = start.current.x + Math.sign(dx || 1) * s;
        y1 = start.current.y + Math.sign(dy || 1) * s;
      }
      const x0 = start.current.x;
      const y0 = start.current.y;
      start.current = null;
      basemap.current = null;

      if (Math.hypot(x1 - x0, y1 - y0) < 2) {
        useSessionStore.getState().setStatusMessage('Shape: drag too small');
        void coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        return;
      }

      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      const baked = rasterizeShape(
        shapeToolSettings.kind,
        x0,
        y0,
        x1,
        y1,
        { enabled: shapeToolSettings.fill && shapeToolSettings.kind !== 'line', color: fg },
        {
          enabled: shapeToolSettings.stroke || shapeToolSettings.kind === 'line',
          width: shapeToolSettings.strokeWidth,
          color: fg,
          dash: shapeToolSettings.dash,
          cap: shapeToolSettings.cap,
          join: shapeToolSettings.join,
          align: shapeToolSettings.align,
        },
      );
      if (!baked) {
        useSessionStore.getState().setStatusMessage('Shape: rasterize failed');
        return;
      }

      void (async () => {
        const label = `${shapeToolSettings.kind} ${Math.round(Math.abs(x1 - x0))}×${Math.round(Math.abs(y1 - y0))}`;
        const reeditId = pendingShapeReeditId;
        let layerId = reeditId;
        if (!layerId) {
          useSessionStore.getState().addLayer(`Shape: ${label}`, fg);
          layerId = useSessionStore.getState().document.activeLayerId;
        }
        if (!layerId || !isCorePaintAvailable()) return;
        await coreEnsureLayer(layerId, false);
        if (reeditId) {
          const b = await coreLayerContentBounds(layerId);
          if (b && b.width > 0) {
            await coreClearLayerRect(layerId, b.x, b.y, b.width, b.height);
          }
        }
        const ox = Math.max(0, baked.x);
        const oy = Math.max(0, baked.y);
        const cw = Math.min(baked.width, width - ox);
        const ch = Math.min(baked.height, height - oy);
        if (cw < 1 || ch < 1) return;
        // Crop if off-canvas
        let pixels = baked.pixels;
        let bw = baked.width;
        let bh = baked.height;
        let sx = 0;
        let sy = 0;
        if (baked.x < 0 || baked.y < 0) {
          sx = Math.max(0, -baked.x);
          sy = Math.max(0, -baked.y);
        }
        if (sx > 0 || sy > 0 || cw < baked.width || ch < baked.height) {
          const cropped = new Uint8ClampedArray(cw * ch * 4);
          for (let row = 0; row < ch; row++) {
            for (let col = 0; col < cw; col++) {
              const si = ((row + sy) * bw + (col + sx)) * 4;
              const di = (row * cw + col) * 4;
              cropped[di] = pixels[si]!;
              cropped[di + 1] = pixels[si + 1]!;
              cropped[di + 2] = pixels[si + 2]!;
              cropped[di + 3] = pixels[si + 3]!;
            }
          }
          pixels = cropped;
          bw = cw;
          bh = ch;
        }
        const ok = await coreLoadLayerPixels(layerId, ox, oy, bw, bh, pixels, {
          sourceOver: true,
        });
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        if (ok) {
          clearPendingShapeReedit();
          const d = useSessionStore.getState().document;
          const L = d.layers[layerId];
          if (L) {
            const rx = Math.min(x0, x1);
            const ry = Math.min(y0, y1);
            const rw = Math.abs(x1 - x0);
            const rh = Math.abs(y1 - y0);
            useSessionStore.getState().setDocument({
              ...d,
              layers: {
                ...d.layers,
                [layerId]: {
                  ...L,
                  name: reeditId ? `Shape: ${label}` : L.name,
                  kind: 'shape',
                  shapeMeta: {
                    shapeKind: shapeToolSettings.kind,
                    x: rx,
                    y: ry,
                    width: rw,
                    height: rh,
                    fill: shapeToolSettings.fill,
                    stroke: shapeToolSettings.stroke,
                    strokeWidth: shapeToolSettings.strokeWidth,
                    strokeCap: shapeToolSettings.cap,
                    strokeJoin: shapeToolSettings.join,
                    strokeAlign: shapeToolSettings.align,
                    dash: shapeToolSettings.dash,
                  },
                },
              },
              revision: d.revision + 1,
              dirty: true,
            });
          } else {
            useSessionStore.getState().markDirty();
          }
          const mode = reeditId ? 're-edit' : 'live shape layer';
          useSessionStore
            .getState()
            .setStatusMessage(`Shape: ${label} committed (${mode})`);
          try {
            const { journalCommit, loadJournal } = await import('../history/crashJournal.js');
            journalCommit(
              loadJournal(),
              `Shape: ${label}`,
              useSessionStore.getState().document.revision,
              { op: reeditId ? 'shape-reedit' : 'shape' },
            );
          } catch {
            /* optional */
          }
        } else {
          useSessionStore.getState().setStatusMessage('Shape: load failed');
        }
      })();
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, [tool, width, height, zoom, panX, panY]);
}
