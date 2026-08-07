/**
 * ThumbnailService — **P2-02**, C22 (`03` §4).
 *
 * 2D canvas only — **never a second GPU context**. When a layer has a paint
 * surface, sample that; otherwise solid-colour placeholder from layer id hash.
 */

import { getLayerSurface } from '../viewport/paintSurface.js';

export interface ThumbnailRequest {
  readonly layerId: string;
  readonly size: number;
}

/**
 * Draw a thumbnail into an existing canvas (imperative).
 * Call from effects / rAF — not from React render.
 */
export function paintLayerThumbnail(
  canvas: HTMLCanvasElement,
  layerId: string,
  size: number,
): void {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  canvas.width = Math.max(1, Math.round(size * dpr));
  canvas.height = Math.max(1, Math.round(size * dpr));
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Checkerboard
  const cell = 4;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const on = ((x / cell) + (y / cell)) % 2 === 0;
      ctx.fillStyle = on ? '#ccc' : '#eee';
      ctx.fillRect(x, y, cell, cell);
    }
  }

  const surf = getLayerSurface(layerId);
  if (surf && surf.width > 0 && surf.height > 0) {
    const tmp = document.createElement('canvas');
    tmp.width = surf.width;
    tmp.height = surf.height;
    const tctx = tmp.getContext('2d');
    if (tctx) {
      const pixels = new Uint8ClampedArray(surf.data);
      tctx.putImageData(new ImageData(pixels, surf.width, surf.height), 0, 0);
      const scale = Math.min(size / surf.width, size / surf.height);
      const dw = Math.max(1, Math.floor(surf.width * scale));
      const dh = Math.max(1, Math.floor(surf.height * scale));
      const ox = Math.floor((size - dw) / 2);
      const oy = Math.floor((size - dh) / 2);
      ctx.drawImage(tmp, 0, 0, surf.width, surf.height, ox, oy, dw, dh);
      return;
    }
  }

  // Stable colour from id
  let h = 0;
  for (let i = 0; i < layerId.length; i++) h = (h * 31 + layerId.charCodeAt(i)) >>> 0;
  const r = (h >> 16) & 0xff;
  const g = (h >> 8) & 0xff;
  const b = h & 0xff;
  ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
  ctx.fillRect(2, 2, size - 4, size - 4);
}