/**
 * ThumbnailService — **P2-02**, C22 (`03` §4).
 *
 * 2D canvas only — **never a second GPU context**. Prefers core LayerThumb
 * query when paint host has pixels; else local paint surface; else hash colour.
 * Imperative only (Rule 2 — never put pixels in React state).
 */

import { getLayerSurface } from '../viewport/paintSurface.js';
import {
  coreLayerThumb,
  isCorePaintAvailable,
} from '../viewport/corePaint.js';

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

  const drawPixels = (
    pixels: Uint8ClampedArray | Uint8Array,
    sw: number,
    sh: number,
  ): void => {
    if (sw < 1 || sh < 1 || pixels.length < sw * sh * 4) return;
    const tmp = document.createElement('canvas');
    tmp.width = sw;
    tmp.height = sh;
    const tctx = tmp.getContext('2d');
    if (!tctx) return;
    const copy = new Uint8ClampedArray(pixels);
    tctx.putImageData(new ImageData(copy, sw, sh), 0, 0);
    const scale = Math.min(size / sw, size / sh);
    const dw = Math.max(1, Math.floor(sw * scale));
    const dh = Math.max(1, Math.floor(sh * scale));
    const ox = Math.floor((size - dw) / 2);
    const oy = Math.floor((size - dh) / 2);
    ctx.drawImage(tmp, 0, 0, sw, sh, ox, oy, dw, dh);
  };

  // Paint whatever we can show synchronously first (layer surface or id-hash
  // swatch) so the panel never renders a bare checkerboard while the core
  // thumbnail query is in flight.
  const surf = getLayerSurface(layerId);
  if (surf && surf.width > 0 && surf.height > 0) {
    drawPixels(surf.data, surf.width, surf.height);
  } else {
    let h = 0;
    for (let i = 0; i < layerId.length; i++)
      h = (h * 31 + layerId.charCodeAt(i)) >>> 0;
    const r = (h >> 16) & 0xff;
    const g = (h >> 8) & 0xff;
    const b = h & 0xff;
    ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
    ctx.fillRect(2, 2, size - 4, size - 4);
  }

  // When the paint host is loaded ask it for a real downscaled thumbnail.
  // The previous `coreDocumentHasPixels()` gate meant freshly opened PSDs
  // (where the flag only flips on the next commit) kept the checkerboard
  // forever; try the query unconditionally and let the core report missing
  // layers via a null result.
  if (!isCorePaintAvailable()) return;
  void coreLayerThumb(layerId, size * 2).then((thumb) => {
    if (!thumb || !ctx) return;
    // Re-paint checker then pixels (async).
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const on = ((x / cell) + (y / cell)) % 2 === 0;
        ctx.fillStyle = on ? '#ccc' : '#eee';
        ctx.fillRect(x, y, cell, cell);
      }
    }
    drawPixels(thumb.pixels, thumb.width, thumb.height);
  });
}
