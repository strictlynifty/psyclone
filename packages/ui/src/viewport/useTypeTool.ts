/**
 * Type tool — **P3-17** modal place + edit (point type MVP).
 *
 * Click canvas → modal session with live caret preview (basemap + overlay).
 * Type characters; Enter = newline; Ctrl+Enter / Esc cancel; Backspace edits.
 * Commit stamps CSS-rasterized multi-line text onto a **new** paint layer
 * (empty underlay so LoadLayerPixels replace does not wipe strokes).
 * Not a live type layer yet — glyphs bake into pixels (P3-15 shaping is core-side).
 */

import { useEffect, useRef } from 'react';

import { useSessionStore } from '@psyclone/ui-state';

import {
  beginType,
  cancelModal,
  commitModal,
  finishModal,
  idleModal,
  type ModalSession,
} from '../modal/ModalSession.js';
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
  /** When true, commit seeds text from sample if user typed nothing. */
  seedFromSample: true,
};

export type RasterizedText = {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
  /** Baseline of first line relative to top of buffer. */
  baseline: number;
};

function hexToRgba(hex: string): [number, number, number, number] {
  const h = hex.replace('#', '');
  if (h.length !== 6) return [0, 202, 227, 255];
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

function fontCss(family: string, sizePx: number): string {
  return `600 ${sizePx}px "${family}", system-ui, sans-serif`;
}

/**
 * Rasterize multi-line text (\n) to a tight RGBA buffer (straight alpha).
 * Pure helper — unit-tested; returns null when 2d/text metrics unavailable.
 */
export function rasterizeTextRgba(
  text: string,
  family: string,
  sizePx: number,
  rgba: [number, number, number, number],
): RasterizedText | null {
  if (!text) return null;
  const measure = document.createElement('canvas');
  const mctx = measure.getContext('2d');
  if (!mctx) return null;
  const font = fontCss(family, sizePx);
  mctx.font = font;
  const lines = text.split('\n');
  const lineH = Math.ceil(sizePx * 1.25);
  let maxW = 0;
  for (const line of lines) {
    const w = mctx.measureText(line || ' ').width;
    if (w > maxW) maxW = w;
  }
  const pad = Math.ceil(sizePx * 0.25);
  const w = Math.max(1, Math.ceil(maxW) + pad * 2);
  const h = Math.max(1, lineH * lines.length + pad * 2);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, w, h);
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]! / 255})`;
  const baseline0 = pad + sizePx;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i] ?? '', pad, baseline0 + i * lineH);
  }
  const img = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, pixels: img.data, baseline: baseline0 };
}

/** Source-over composite `src` onto transparent dest (straight alpha). */
export function cropRgba(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  maxW: number,
  maxH: number,
): { width: number; height: number; pixels: Uint8ClampedArray } {
  const tw = Math.min(sw, maxW);
  const th = Math.min(sh, maxH);
  if (tw === sw && th === sh) return { width: sw, height: sh, pixels: src };
  const cropped = new Uint8ClampedArray(tw * th * 4);
  for (let row = 0; row < th; row++) {
    for (let col = 0; col < tw; col++) {
      const si = (row * sw + col) * 4;
      const di = (row * tw + col) * 4;
      cropped[di] = src[si]!;
      cropped[di + 1] = src[si + 1]!;
      cropped[di + 2] = src[si + 2]!;
      cropped[di + 3] = src[si + 3]!;
    }
  }
  return { width: tw, height: th, pixels: cropped };
}

type Session = {
  /** Document-space click — first baseline origin. */
  originX: number;
  originY: number;
  text: string;
  caret: number;
};

let basemap: HTMLCanvasElement | null = null;
let modal: ModalSession = idleModal();

function captureBasemap(canvas: HTMLCanvasElement): void {
  const snap = document.createElement('canvas');
  snap.width = canvas.width;
  snap.height = canvas.height;
  const ctx = snap.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(canvas, 0, 0);
  basemap = snap;
}

function restoreBasemap(canvas: HTMLCanvasElement): void {
  if (!basemap) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(basemap, 0, 0);
}

function paintPreview(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  zoom: number,
  panX: number,
  panY: number,
  session: Session,
): void {
  restoreBasemap(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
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
  const size = typeToolSettings.sizePx;
  const family = typeToolSettings.family;
  const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
  const lines = session.text.split('\n');
  const lineH = size * 1.25;
  ctx.save();
  ctx.font = fontCss(family, size * scale);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = fg;
  // Scale font for device: measure in device px
  ctx.font = fontCss(family, Math.max(8, size * scale));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const dx = ox + session.originX * scale;
    const dy = oy + (session.originY + i * lineH) * scale;
    ctx.fillText(line, dx, dy);
  }
  // Caret
  const before = session.text.slice(0, session.caret);
  const caretLines = before.split('\n');
  const row = caretLines.length - 1;
  const colText = caretLines[row] ?? '';
  const caretX =
    ox +
    session.originX * scale +
    ctx.measureText(colText).width;
  const caretY0 = oy + (session.originY + row * lineH) * scale;
  const caretH = size * scale;
  ctx.strokeStyle = fg;
  ctx.lineWidth = Math.max(1, dpr);
  ctx.beginPath();
  ctx.moveTo(caretX + 0.5, caretY0 - caretH + 2);
  ctx.lineTo(caretX + 0.5, caretY0 + 2);
  ctx.stroke();
  // Origin crosshair (subtle)
  ctx.strokeStyle = 'rgba(0,230,255,0.45)';
  ctx.setLineDash([3 * dpr, 3 * dpr]);
  const ox0 = ox + session.originX * scale;
  const oy0 = oy + session.originY * scale;
  ctx.beginPath();
  ctx.moveTo(ox0 - 8 * dpr, oy0);
  ctx.lineTo(ox0 + 8 * dpr, oy0);
  ctx.moveTo(ox0, oy0 - 8 * dpr);
  ctx.lineTo(ox0, oy0 + 8 * dpr);
  ctx.stroke();
  ctx.restore();
}

export function useTypeTool(): void {
  const tool = useSessionStore((s) => s.activeToolId);
  const width = useSessionStore((s) => s.document.width);
  const height = useSessionStore((s) => s.document.height);
  const zoom = useSessionStore((s) => s.view.zoom);
  const panX = useSessionStore((s) => s.view.panX);
  const panY = useSessionStore((s) => s.view.panY);
  const sessionRef = useRef<Session | null>(null);
  const committing = useRef(false);

  useEffect(() => {
    if (tool !== 'type') {
      // Leaving Type: commit if mid-edit (Photoshop tool-switch).
      const s = sessionRef.current;
      sessionRef.current = null;
      basemap = null;
      modal = idleModal();
      if (s && s.text.trim()) {
        // Fire-and-forget commit is hard without canvas; cancel instead.
        useSessionStore
          .getState()
          .setStatusMessage('Type: left tool — unfinished edit discarded');
      }
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>(
      '[data-testid="document-canvas"]',
    );
    if (!canvas) return;

    useSessionStore
      .getState()
      .setStatusMessage(
        'Type: click to place caret · type · Enter = line · Ctrl+Enter commit · Esc cancel',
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

    const redraw = (): void => {
      const s = sessionRef.current;
      if (!s) return;
      paintPreview(canvas, width, height, zoom, panX, panY, s);
    };

    const commitSession = async (): Promise<void> => {
      if (committing.current) return;
      const s = sessionRef.current;
      if (!s) return;
      let text = s.text;
      if (!text.trim() && typeToolSettings.seedFromSample) {
        text = typeToolSettings.sample;
      }
      if (!text.trim()) {
        sessionRef.current = null;
        modal = cancelModal(modal);
        modal = finishModal(modal);
        restoreBasemap(canvas);
        basemap = null;
        useSessionStore.getState().setStatusMessage('Type: cancelled (empty)');
        return;
      }
      committing.current = true;
      modal = commitModal(modal);
      const fg = useSessionStore.getState().foregroundHex ?? '#00cae3';
      const color = hexToRgba(fg);
      const baked = rasterizeTextRgba(
        text,
        typeToolSettings.family,
        typeToolSettings.sizePx,
        color,
      );
      if (!baked) {
        committing.current = false;
        useSessionStore.getState().setStatusMessage('Type: rasterize failed');
        return;
      }
      // Anchor: origin is first baseline; buffer top is originY - baseline.
      const x = Math.max(0, Math.floor(s.originX - 4));
      const y = Math.max(0, Math.floor(s.originY - baked.baseline));
      const maxW = Math.min(baked.width, width - x);
      const maxH = Math.min(baked.height, height - y);
      if (maxW < 1 || maxH < 1) {
        committing.current = false;
        return;
      }
      const cropped = cropRgba(baked.pixels, baked.width, baked.height, maxW, maxH);

      // New empty layer so replace load does not wipe existing strokes.
      const label =
        text.length > 24 ? `${text.slice(0, 24).replace(/\n/g, ' ')}…` : text.replace(/\n/g, ' ');
      useSessionStore.getState().addLayer(`Type: ${label}`, '#00cae3');
      const layerId = useSessionStore.getState().document.activeLayerId;
      if (!layerId || !isCorePaintAvailable()) {
        committing.current = false;
        useSessionStore.getState().setStatusMessage('Type: no layer / core');
        return;
      }
      await coreEnsureLayer(layerId, false);
      const ok = await coreLoadLayerPixels(
        layerId,
        x,
        y,
        cropped.width,
        cropped.height,
        cropped.pixels,
      );
      sessionRef.current = null;
      basemap = null;
      modal = finishModal(modal);
      if (ok) {
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
        useSessionStore.getState().markDirty();
        // Keep sample in sync for panel
        typeToolSettings.sample = text.includes('\n')
          ? text.split('\n')[0] || text
          : text;
        useSessionStore
          .getState()
          .setStatusMessage(`Type: committed “${label}” at ${x},${y} (new layer)`);
      } else {
        useSessionStore.getState().setStatusMessage('Type: commit failed');
        await coreFlattenToCanvas(canvas, width, height, zoom, panX, panY);
      }
      committing.current = false;
    };

    const onDown = (e: PointerEvent): void => {
      if (committing.current) return;
      // Second click while editing: commit then start new (or just ignore)
      if (sessionRef.current) {
        void commitSession().then(() => {
          // place new after commit if still type tool
        });
        return;
      }
      const p = mapEvent(e);
      if (!p || !isCorePaintAvailable()) {
        useSessionStore
          .getState()
          .setStatusMessage('Type: need core ready');
        return;
      }
      e.preventDefault();
      captureBasemap(canvas);
      const seed =
        typeToolSettings.seedFromSample && typeToolSettings.sample
          ? typeToolSettings.sample
          : '';
      sessionRef.current = {
        originX: p.x,
        originY: p.y,
        text: seed,
        caret: seed.length,
      };
      modal = beginType();
      useSessionStore
        .getState()
        .setStatusMessage(
          'Type: editing — Enter = newline · Ctrl+Enter commit · Esc cancel',
        );
      redraw();
    };

    const onKey = (e: KeyboardEvent): void => {
      const s = sessionRef.current;
      if (!s || committing.current) return;
      // Do not steal keys from panel inputs
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        sessionRef.current = null;
        modal = cancelModal(modal);
        modal = finishModal(modal);
        restoreBasemap(canvas);
        basemap = null;
        useSessionStore.getState().setStatusMessage('Type: cancelled');
        return;
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void commitSession();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const next =
          s.text.slice(0, s.caret) + '\n' + s.text.slice(s.caret);
        sessionRef.current = { ...s, text: next, caret: s.caret + 1 };
        redraw();
        return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault();
        if (s.caret <= 0) return;
        const next = s.text.slice(0, s.caret - 1) + s.text.slice(s.caret);
        sessionRef.current = { ...s, text: next, caret: s.caret - 1 };
        redraw();
        return;
      }
      if (e.key === 'Delete') {
        e.preventDefault();
        if (s.caret >= s.text.length) return;
        const next = s.text.slice(0, s.caret) + s.text.slice(s.caret + 1);
        sessionRef.current = { ...s, text: next };
        redraw();
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        sessionRef.current = { ...s, caret: Math.max(0, s.caret - 1) };
        redraw();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        sessionRef.current = {
          ...s,
          caret: Math.min(s.text.length, s.caret + 1),
        };
        redraw();
        return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const next = s.text.slice(0, s.caret) + e.key + s.text.slice(s.caret);
        sessionRef.current = { ...s, text: next, caret: s.caret + 1 };
        redraw();
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    canvas.style.cursor = 'text';
    return () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
      canvas.style.cursor = '';
      sessionRef.current = null;
      basemap = null;
      modal = idleModal();
    };
  }, [tool, width, height, zoom, panX, panY]);
}
