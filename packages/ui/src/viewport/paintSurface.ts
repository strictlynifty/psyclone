/**
 * Imperative paint surface — **outside** React/Zustand (Rule 2).
 * Holds per-layer RGBA buffers for live stroke testing until WASM paint is bound.
 */

export interface LayerSurface {
  width: number;
  height: number;
  /** Straight RGBA8 */
  data: Uint8ClampedArray;
}

const surfaces = new Map<string, LayerSurface>();

export function ensureLayerSurface(
  layerId: string,
  width: number,
  height: number,
  fill?: [number, number, number, number],
): LayerSurface {
  let s = surfaces.get(layerId);
  if (!s || s.width !== width || s.height !== height) {
    const data = new Uint8ClampedArray(width * height * 4);
    if (fill) {
      for (let i = 0; i < width * height; i++) {
        data[i * 4] = fill[0]!;
        data[i * 4 + 1] = fill[1]!;
        data[i * 4 + 2] = fill[2]!;
        data[i * 4 + 3] = fill[3]!;
      }
    }
    s = { width, height, data };
    surfaces.set(layerId, s);
  }
  return s;
}

export function getLayerSurface(layerId: string): LayerSurface | undefined {
  return surfaces.get(layerId);
}

export function clearSurfaces(): void {
  surfaces.clear();
}

/** Soft round dab (matches core falloff hardness). `erase` punches alpha. */
export function stampDab(
  surf: LayerSurface,
  cx: number,
  cy: number,
  diameter: number,
  hardness: number,
  rgba: [number, number, number, number],
  flow = 1,
  erase = false,
): void {
  const r = Math.max(0.5, diameter * 0.5);
  const x0 = Math.max(0, Math.floor(cx - r - 1));
  const y0 = Math.max(0, Math.floor(cy - r - 1));
  const x1 = Math.min(surf.width - 1, Math.ceil(cx + r + 1));
  const y1 = Math.min(surf.height - 1, Math.ceil(cy + r + 1));
  const h = Math.min(1, Math.max(0, hardness));
  const flowA = Math.min(1, Math.max(0, flow)) * (rgba[3]! / 255);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const rn = Math.hypot(dx, dy) / r;
      if (rn >= 1) continue;
      let cov: number;
      if (h >= 1) cov = 1;
      else if (rn <= h) cov = 1;
      else {
        const t = (rn - h) / Math.max(1e-6, 1 - h);
        const s = t * t * (3 - 2 * t);
        cov = 1 - s;
      }
      const sa = cov * flowA;
      if (sa <= 0) continue;
      const i = (y * surf.width + x) * 4;
      const da = surf.data[i + 3]! / 255;
      if (erase) {
        const outA = da * (1 - sa);
        if (outA <= 1e-4) {
          surf.data[i] = 0;
          surf.data[i + 1] = 0;
          surf.data[i + 2] = 0;
          surf.data[i + 3] = 0;
        } else {
          surf.data[i + 3] = Math.round(outA * 255);
        }
        continue;
      }
      const outA = sa + da * (1 - sa);
      if (outA <= 0) continue;
      for (let c = 0; c < 3; c++) {
        const sc = rgba[c]! / 255;
        const dc = da > 0 ? surf.data[i + c]! / 255 : 0;
        const co = (sc * sa + dc * da * (1 - sa)) / outA;
        surf.data[i + c] = Math.round(co * 255);
      }
      surf.data[i + 3] = Math.round(outA * 255);
    }
  }
}

/**
 * Letterbox scale for document into a surface of size `surfaceW`×`surfaceH`
 * (same unit as the pad — CSS px or device px). Callers pass consistent units.
 */
export function fitDocumentScale(
  surfaceW: number,
  surfaceH: number,
  docW: number,
  docH: number,
  viewZoom = 1,
  pad = 24,
  /** Document-space pan (from ViewState). */
  panX = 0,
  panY = 0,
): { scale: number; ox: number; oy: number; dw: number; dh: number } {
  const fit = Math.min((surfaceW - pad * 2) / docW, (surfaceH - pad * 2) / docH, 1);
  const scale = Math.max(1e-6, fit * Math.max(0.05, Math.min(32, viewZoom)));
  const dw = docW * scale;
  const dh = docH * scale;
  const ox = (surfaceW - dw) / 2 - panX * scale;
  const oy = (surfaceH - dh) / 2 - panY * scale;
  return { scale, ox, oy, dw, dh };
}

/** Composite all listed layers bottom-first onto canvas. */
export function compositeToCanvas(
  canvas: HTMLCanvasElement,
  layerIds: readonly string[],
  docW: number,
  docH: number,
  viewZoom = 1,
  panX = 0,
  panY = 0,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // checker
  const cell = Math.max(8, Math.floor(12 * dpr));
  for (let y = 0; y < canvas.height; y += cell) {
    for (let x = 0; x < canvas.width; x += cell) {
      ctx.fillStyle = ((x / cell) | 0) + ((y / cell) | 0) & 1 ? '#333' : '#2a2a2a';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  if (docW <= 0 || docH <= 0) return;
  const pad = 24 * dpr;
  const { scale, ox, oy, dw, dh } = fitDocumentScale(
    canvas.width,
    canvas.height,
    docW,
    docH,
    viewZoom,
    pad,
    panX,
    panY,
  );

  const tmp = document.createElement('canvas');
  tmp.width = docW;
  tmp.height = docH;
  const tctx = tmp.getContext('2d');
  if (!tctx) return;

  for (const id of layerIds) {
    const s = surfaces.get(id);
    if (!s) continue;
    // Copy into a fresh buffer so ImageData gets a plain ArrayBuffer (not SAB).
    const pixels = new Uint8ClampedArray(s.data);
    const img = new ImageData(pixels, s.width, s.height);
    tctx.clearRect(0, 0, docW, docH);
    tctx.putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0, docW, docH, ox, oy, dw, dh);
  }
  ctx.strokeStyle = '#888';
  ctx.lineWidth = dpr;
  ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
}