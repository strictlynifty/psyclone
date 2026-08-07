/**
 * View-transform present — pan/zoom must NOT re-FlattenRgba.
 *
 * Document pixels are cached after each successful core flatten. Hand-tool pan
 * and zoom only re-blit the cache with a new letterbox transform. That was the
 * Hand lag regression: every pointermove setView → FlattenRgba queue
 * (1s drag → multi-minute 1-frame/~5s playback).
 */

import { fitDocumentScale } from './paintSurface.js';

/** 1:1 document-space composite (last FlattenRgba). */
let docCache: HTMLCanvasElement | null = null;
let cacheW = 0;
let cacheH = 0;

/** Reused checker pattern so pan does not nest thousands of fillRect calls. */
let checkerPattern: CanvasPattern | null = null;
let checkerCell = 0;

export function hasDocCache(): boolean {
  return docCache !== null && cacheW > 0 && cacheH > 0;
}

export function clearDocCache(): void {
  docCache = null;
  cacheW = 0;
  cacheH = 0;
}

function fillChecker(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  dpr: number,
): void {
  const cell = Math.max(8, Math.floor(12 * dpr));
  if (!checkerPattern || checkerCell !== cell) {
    const tile = document.createElement('canvas');
    tile.width = cell * 2;
    tile.height = cell * 2;
    const tctx = tile.getContext('2d');
    if (!tctx) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    tctx.fillStyle = '#2a2a2a';
    tctx.fillRect(0, 0, cell * 2, cell * 2);
    tctx.fillStyle = '#333';
    tctx.fillRect(0, 0, cell, cell);
    tctx.fillRect(cell, cell, cell, cell);
    checkerPattern = ctx.createPattern(tile, 'repeat');
    checkerCell = cell;
  }
  if (checkerPattern) {
    ctx.fillStyle = checkerPattern;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, w, h);
  }
}

/** Store document-space RGBA8 as the pan/zoom source. */
export function setDocCacheFromPixels(
  width: number,
  height: number,
  pixels: Uint8ClampedArray | Uint8Array,
): void {
  if (width < 1 || height < 1 || pixels.length < width * height * 4) return;
  if (!docCache || cacheW !== width || cacheH !== height) {
    docCache = document.createElement('canvas');
    docCache.width = width;
    docCache.height = height;
    cacheW = width;
    cacheH = height;
  }
  const ctx = docCache.getContext('2d');
  if (!ctx) return;
  // ImageData requires a tightly sized Uint8ClampedArray (not a partial view).
  const needed = width * height * 4;
  let copy: Uint8ClampedArray;
  if (
    pixels instanceof Uint8ClampedArray &&
    pixels.byteOffset === 0 &&
    pixels.byteLength === needed &&
    pixels.buffer.byteLength === needed
  ) {
    copy = pixels;
  } else {
    copy = new Uint8ClampedArray(needed);
    copy.set(
      pixels instanceof Uint8ClampedArray
        ? pixels.subarray(0, needed)
        : pixels.subarray(0, needed),
    );
  }
  ctx.putImageData(new ImageData(copy, width, height), 0, 0);
}

/**
 * Blit cached document into the viewport with letterbox + pan + zoom.
 * Synchronous — safe to call every pointermove / rAF during Hand drag.
 */
export function blitDocCacheToViewport(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
): boolean {
  if (!docCache || cacheW < 1 || cacheH < 1) return false;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  fillChecker(ctx, canvas.width, canvas.height, dpr);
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
  ctx.imageSmoothingEnabled = zoom < 1.01;
  ctx.drawImage(docCache, 0, 0, cacheW, cacheH, ox, oy, dw, dh);
  ctx.strokeStyle = '#888';
  ctx.lineWidth = dpr;
  ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
  return true;
}
