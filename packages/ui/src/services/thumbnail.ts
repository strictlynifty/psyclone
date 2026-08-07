/**
 * ThumbnailService — **P2-02**, C22 (`03` §4).
 *
 * 2D canvas only — **never a second GPU context**. Mip-backed later; Phase 2
 * ships a solid-colour placeholder from layer id hash.
 */

export interface ThumbnailRequest {
  readonly layerId: string;
  readonly size: number;
}

/**
 * Draw a placeholder thumbnail into an existing canvas (imperative).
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
  // Stable colour from id
  let h = 0;
  for (let i = 0; i < layerId.length; i++) h = (h * 31 + layerId.charCodeAt(i)) >>> 0;
  const r = (h >> 16) & 0xff;
  const g = (h >> 8) & 0xff;
  const b = h & 0xff;
  ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
  ctx.fillRect(2, 2, size - 4, size - 4);
}