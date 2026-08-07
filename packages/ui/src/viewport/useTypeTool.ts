/**
 * Type tool — **P3-17** MVP: click canvas to stamp CSS-rasterized text onto
 * the active paint layer (LoadLayerPixels). Not a live type layer yet; glyphs
 * are baked into pixels. Panel holds family/size/sample; tool places them.
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  coreEnsureLayer,
  coreFlattenToCanvas,
  coreLoadLayerPixels,
  isCorePaintAvailable,
} from './corePaint.js';
import { fitDocumentScale } from './paintSurface.js';

/** Shared with TypePanel — last type settings. */
export const typeToolSettings = {
  family: 'Segoe UI',
  sizePx: 48,
  sample: 'Psyclone',
};

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 202, 227, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Rasterize text to a tight RGBA buffer (straight alpha). */
export function rasterizeTextRgba(
  text: string,
  family: string,
  sizePx: number,
  rgba: [number, number, number, number],
): { width: number; height: number; pixels: Uint8ClampedArray } | null {
  if (!text) return null;
  const measure = document.createElement('canvas');
  const mctx = measure.getContext('2d');
  if (!mctx) return null;
  const font = `600 ${sizePx}px "${family}", system-ui, sans-serif`;
  mctx.font = font;
  const metrics = mctx.measureText(text);
  const pad = Math.ceil(sizePx * 0.25);
  const w = Math.max(1, Math.ceil(metrics.width) + pad * 2);
  const h = Math.max(1, Math.ceil(sizePx * 1.35) + pad * 2);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  const baseline = pad + sizePx;
  ctx.fillText(text, pad, baseline);
  const img = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, pixels: img.data };
}

export function useTypeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const activeLayerId = useSessionStore((s) => s.document.activeLayerId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const placing = useRef(false);

  useEffect(() => {
    if (tool !== 'type') return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    useSessionStore
      .getState()
      .setStatusMessage(
        `Type tool: click to place “${typeToolSettings.sample}” on active layer`,
      );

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
      if (placing.current) return;
      const p = mapEvent(e);
      if (!p || !activeLayerId || !isCorePaintAvailable()) {
        useSessionStore
          .getState()
          .setStatusMessage('Type: need active layer + core ready');
        return;
      }
      e.preventDefault();
      placing.current = true;
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      const color = hexToRgba(fg);
      const baked = rasterizeTextRgba(
        typeToolSettings.sample,
        typeToolSettings.family,
        typeToolSettings.sizePx,
        color,
      );
      if (!baked) {
        placing.current = false;
        return;
      }
      // Anchor top-left of text box near click (baseline-ish: shift up by size).
      const x = Math.max(0, Math.floor(p.x - 4));
      const y = Math.max(0, Math.floor(p.y - typeToolSettings.sizePx));
      const maxW = Math.min(baked.width, width - x);
      const maxH = Math.min(baked.height, height - y);
      if (maxW < 1 || maxH < 1) {
        placing.current = false;
        return;
      }
      // Crop pixels if near edge
      let pixels = baked.pixels;
      let tw = baked.width;
      let th = baked.height;
      if (maxW < baked.width || maxH < baked.height) {
        const cropped = new Uint8ClampedArray(maxW * maxH * 4);
        for (let row = 0; row < maxH; row++) {
          for (let col = 0; col < maxW; col++) {
            const si = (row * baked.width + col) * 4;
            const di = (row * maxW + col) * 4;
            cropped[di] = baked.pixels[si]!;
            cropped[di + 1] = baked.pixels[si + 1]!;
            cropped[di + 2] = baked.pixels[si + 2]!;
            cropped[di + 3] = baked.pixels[si + 3]!;
          }
        }
        pixels = cropped;
        tw = maxW;
        th = maxH;
      }

      void (async () => {
        await coreEnsureLayer(activeLayerId, false);
        const ok = await coreLoadLayerPixels(
          activeLayerId,
          x,
          y,
          tw,
          th,
          pixels,
        );
        if (ok) {
          await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
          useSessionStore.getState().markDirty();
          useSessionStore
            .getState()
            .setStatusMessage(
              `Type: placed “${typeToolSettings.sample}” on layer at ${x},${y}`,
            );
        } else {
          useSessionStore.getState().setStatusMessage('Type: place failed');
        }
        placing.current = false;
      })();
    };

    canvas.addEventListener('pointerdown', onDown);
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
    };
  }, [tool, activeLayerId, width, height, zoom, panX, panY]);
}
