/**
 * View-transform present — pan/zoom must NOT re-FlattenRgba.
 *
 * Document pixels are cached after each successful core flatten. Hand-tool pan
 * and zoom only re-blit the cache with a new letterbox transform. That was the
 * Hand lag regression: every pointermove setView → FlattenRgba queue
 * (1s drag → multi-minute 1-frame/~5s playback).
 */

import { applyProofPresentToCanvas } from '../color/proofPresent.js';
import { proxyPresentReduced } from '../services/proxySession.js';
import { filterPresentPixels } from './channelPresent.js';
import { fitDocumentScale } from './paintSurface.js';

/** 1:1 document-space composite (last FlattenRgba). */
let docCache: HTMLCanvasElement | null = null;
let cacheW = 0;
let cacheH = 0;
/** Half-res scratch for Proxy View present (transient FixedBuffer-class; not a layer). */
let proxyScratch: HTMLCanvasElement | null = null;
/** Document bit depth for P6-10 32-bit preview exposure on blit. */
let presentBlitBitDepth: 8 | 16 | 32 = 8;

/** Call when Image Mode / document bitDepth changes (present post-process). */
export function setPresentBlitBitDepth(depth: 8 | 16 | 32): void {
  if (depth === 8 || depth === 16 || depth === 32) presentBlitBitDepth = depth;
}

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
  proxyScratch = null;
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

function toImageDataPixels(
  width: number,
  height: number,
  pixels: Uint8ClampedArray | Uint8Array,
): Uint8ClampedArray<ArrayBuffer> | null {
  const needed = width * height * 4;
  if (width < 1 || height < 1 || pixels.length < needed) return null;
  // Always allocate a tight buffer — ImageData rejects shared/partial views in
  // some environments (and jsdom is picky about buffer ownership). Typed as
  // ArrayBuffer-backed so ImageData's ImageDataArray overload accepts it.
  const buffer = new ArrayBuffer(needed);
  const copy = new Uint8ClampedArray(buffer);
  copy.set(pixels.subarray(0, needed));
  return copy;
}

/** Store document-space RGBA8 as the pan/zoom source. */
export function setDocCacheFromPixels(
  width: number,
  height: number,
  pixels: Uint8ClampedArray | Uint8Array,
): void {
  if (width < 1 || height < 1) return;
  // Channel isolate / eye toggles — present path only (P3-24), never React state.
  const filtered = filterPresentPixels(pixels);
  const copy = toImageDataPixels(width, height, filtered);
  if (!copy) return;
  if (!docCache || cacheW !== width || cacheH !== height) {
    docCache = document.createElement('canvas');
    docCache.width = width;
    docCache.height = height;
    cacheW = width;
    cacheH = height;
  }
  const ctx = docCache.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(copy, width, height), 0, 0);
}

/**
 * Patch a dirty ROI into an existing full-document cache (ROI present path).
 * Returns false when cache is cold / size mismatch / OOB.
 */
export function patchDocCacheRoi(
  docW: number,
  docH: number,
  roiX: number,
  roiY: number,
  roiW: number,
  roiH: number,
  pixels: Uint8ClampedArray | Uint8Array,
): boolean {
  if (!docCache || cacheW !== docW || cacheH !== docH) return false;
  if (roiW < 1 || roiH < 1) return false;
  if (roiX < 0 || roiY < 0 || roiX + roiW > docW || roiY + roiH > docH) {
    return false;
  }
  const copy = toImageDataPixels(roiW, roiH, pixels);
  if (!copy) return false;
  const ctx = docCache.getContext('2d');
  if (!ctx) return false;
  try {
    ctx.putImageData(new ImageData(copy, roiW, roiH), roiX, roiY);
    return true;
  } catch {
    // jsdom / incomplete 2d — treat as failed patch so callers full-flatten.
    return false;
  }
}

/**
 * Blit cached document into the viewport with letterbox + pan + zoom.
 * Synchronous — safe to call every pointermove / rAF during Hand drag.
 *
 * **P5-08 Proxy View:** when `proxyPresentReduced()` is true, blit via a ½-linear
 * intermediate (mip-ish upsample) so the viewport shows reduced fidelity until the
 * one-click full-resolution override. Numbers/flags live in `proxySession` (Rule 2).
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
  const reduced = proxyPresentReduced();
  ctx.imageSmoothingEnabled = zoom < 1.01 || reduced;
  if (reduced) {
    // Half-linear intermediate ≈ mip L+1 then upsample (B.2.3 gate 4 visual).
    const halfW = Math.max(1, Math.floor(cacheW / 2));
    const halfH = Math.max(1, Math.floor(cacheH / 2));
    if (!proxyScratch || proxyScratch.width !== halfW || proxyScratch.height !== halfH) {
      proxyScratch = document.createElement('canvas');
      proxyScratch.width = halfW;
      proxyScratch.height = halfH;
    }
    const sctx = proxyScratch.getContext('2d');
    if (sctx) {
      sctx.imageSmoothingEnabled = true;
      sctx.clearRect(0, 0, halfW, halfH);
      sctx.drawImage(docCache, 0, 0, cacheW, cacheH, 0, 0, halfW, halfH);
      ctx.drawImage(proxyScratch, 0, 0, halfW, halfH, ox, oy, dw, dh);
    } else {
      ctx.drawImage(docCache, 0, 0, cacheW, cacheH, ox, oy, dw, dh);
    }
  } else {
    ctx.drawImage(docCache, 0, 0, cacheW, cacheH, ox, oy, dw, dh);
  }
  // P6-19 soft proof / gamut warning + P6-10 32-bit preview exposure.
  // bitDepth is set by present callers via setPresentBlitBitDepth (avoids store import).
  applyProofPresentToCanvas(ctx, ox, oy, dw, dh, presentBlitBitDepth);
  ctx.strokeStyle = '#888';
  ctx.lineWidth = dpr;
  ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
  return true;
}
