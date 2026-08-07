/**
 * CPU stand-in present for the shell — paints document structure as solid
 * layers (not real pixels from the core). Rule 2: this is the *viewport*
 * imperative path, not React state holding buffers.
 */

import type { DocumentMirror } from '@psyclone/ui-state';

function parseColor(hex: string | undefined, opacity: number): string {
  const h = hex ?? '#888888';
  const m = /^#?([0-9a-f]{6})$/i.exec(h);
  if (!m) return `rgba(136,136,136,${opacity / 255})`;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${(opacity / 255).toFixed(3)})`;
}

/** Draw checkerboard + visible layers (bottom-to-top). */
export function paintDocumentPreview(
  canvas: HTMLCanvasElement,
  doc: DocumentMirror,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  // Checkerboard
  const cell = Math.max(8, Math.floor(16 * (window.devicePixelRatio || 1)));
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const on = ((x / cell) | 0) + ((y / cell) | 0);
      ctx.fillStyle = on % 2 === 0 ? '#2a2a2a' : '#333333';
      ctx.fillRect(x, y, cell, cell);
    }
  }

  if (doc.width <= 0 || doc.height <= 0) {
    ctx.fillStyle = '#aaa';
    ctx.font = `${12 * (window.devicePixelRatio || 1)}px system-ui`;
    ctx.fillText('No document', 16, 32);
    return;
  }

  // Fit document into canvas with letterboxing
  const pad = 24 * (window.devicePixelRatio || 1);
  const scale = Math.min((w - pad * 2) / doc.width, (h - pad * 2) / doc.height, 1);
  const dw = doc.width * scale;
  const dh = doc.height * scale;
  const ox = (w - dw) / 2;
  const oy = (h - dh) / 2;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(ox + 4, oy + 4, dw, dh);

  // Layers bottom → top
  for (const id of doc.roots) {
    const layer = doc.layers[id];
    if (!layer || !layer.visible) continue;
    ctx.fillStyle = parseColor(layer.previewColor, layer.opacity);
    // Simple stacked rectangles inset slightly per layer for visual stacking
    const inset = (doc.roots.indexOf(id) % 5) * 6 * (window.devicePixelRatio || 1);
    ctx.fillRect(ox + inset, oy + inset, Math.max(1, dw - inset * 2), Math.max(1, dh - inset * 2));
  }

  // Border
  ctx.strokeStyle = '#888';
  ctx.lineWidth = Math.max(1, window.devicePixelRatio || 1);
  ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);

  // Label
  ctx.fillStyle = '#ccc';
  ctx.font = `${11 * (window.devicePixelRatio || 1)}px system-ui,sans-serif`;
  ctx.fillText(
    `${doc.title}  ${doc.width}×${doc.height}${doc.dirty ? ' •' : ''}`,
    ox,
    oy - 6 * (window.devicePixelRatio || 1),
  );
}