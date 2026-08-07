/**
 * Core stroke path — **P2-24 depth**, `03` §6.3 BeginStroke / StrokeSamples / EndStroke.
 *
 * Imperative module (Rule 2): no React, no Zustand pixel state. Submits coarse
 * sample batches to the document worker and flattens ROI for present.
 */

import type { BrushSpec, Command, CommandBatch, LayerId } from '@psyclone/shared-types';
import { isOk } from '@psyclone/core-bindings';

import { coreHandle } from '../app/coreConnection.js';

/** Deterministic LayerId from a mirror key (ADR-029: recorded, not clock-based). */
export function layerIdFromMirrorKey(key: string): LayerId {
  // Crockford base-32 only (no I/L/O/U). Fixed high-order timestamp digits so the
  // 48-bit ms field stays in range; hash fills the rest so redo is stable.
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let out = '01'; // small timestamp prefix (valid ULID start)
  let x = h;
  for (let i = 0; i < 24; i++) {
    x = Math.imul(x ^ (i + 1), 16777619) >>> 0;
    out += alphabet[x & 31]!;
  }
  return out as LayerId;
}

function b64ToBytes(b64: string): Uint8ClampedArray {
  const bin = atob(b64);
  const out = new Uint8ClampedArray(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let sampleBuf: number[] = [];
let strokeOpen = false;
let docId = 'shell-doc';

export function setPaintDocumentId(id: string): void {
  docId = id;
}

export function isCorePaintAvailable(): boolean {
  return coreHandle() !== null;
}

export async function coreBeginStroke(
  mirrorLayerId: string,
  brush: BrushSpec,
  seed: number,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const layer = layerIdFromMirrorKey(mirrorLayerId);
  const cmd: Command = {
    op: 'BeginStroke',
    layer,
    brush,
    seed,
  };
  sampleBuf = [];
  strokeOpen = true;
  // Streaming batch: history none until EndStroke.
  const batch: CommandBatch = {
    batchId: `stroke-begin-${seed}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'streaming',
    history: { kind: 'none' },
    commands: [cmd],
    deadlineMs: null,
    seq: Date.now() % 1_000_000_000,
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

/** Queue one sample (x,y,pressure). Flushed in batches. */
export function coreQueueSample(x: number, y: number, pressure: number): void {
  if (!strokeOpen) return;
  sampleBuf.push(x, y, pressure, 0, 0, performance.now());
}

export async function coreFlushSamples(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle || !strokeOpen || sampleBuf.length === 0) return true;
  const samples = sampleBuf;
  sampleBuf = [];
  const cmd: Command = { op: 'StrokeSamples', samples };
  const batch: CommandBatch = {
    batchId: `stroke-samp-${samples.length}`,
    documentId: docId,
    baseRevision: null,
    transaction: 'streaming',
    history: { kind: 'none' },
    commands: [cmd],
    deadlineMs: null,
    seq: Date.now() % 1_000_000_000,
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

export async function coreEndStroke(): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  await coreFlushSamples();
  strokeOpen = false;
  const batch: CommandBatch = {
    batchId: `stroke-end`,
    documentId: docId,
    baseRevision: null,
    transaction: 'atomic',
    history: { kind: 'entry', label: 'Brush Stroke' },
    commands: [{ op: 'EndStroke' }],
    deadlineMs: null,
    seq: Date.now() % 1_000_000_000,
  };
  const r = await handle.submit(batch);
  return isOk(r) && r.value.ok;
}

/** Present: pull flattened ROI from core into canvas (letterboxed by caller). */
export async function coreFlattenToCanvas(
  canvas: HTMLCanvasElement,
  docW: number,
  docH: number,
  viewZoom = 1,
): Promise<boolean> {
  const handle = coreHandle();
  if (!handle) return false;
  const r = await handle.query({
    kind: 'FlattenRgba',
    roi: { x: 0, y: 0, width: docW, height: docH },
  });
  if (!isOk(r) || r.value.kind !== 'FlattenRgba') return false;
  const { width, height, rgba_b64 } = r.value as {
    kind: 'FlattenRgba';
    width: number;
    height: number;
    rgba_b64: string;
  };
  const pixels = b64ToBytes(rgba_b64);
  if (pixels.length < width * height * 4) return false;

  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  // checker
  const cell = Math.max(8, Math.floor(12 * dpr));
  for (let y = 0; y < canvas.height; y += cell) {
    for (let x = 0; x < canvas.width; x += cell) {
      ctx.fillStyle =
        ((x / cell) | 0) + ((y / cell) | 0) & 1 ? '#333' : '#2a2a2a';
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const tmp = document.createElement('canvas');
  tmp.width = width;
  tmp.height = height;
  const tctx = tmp.getContext('2d');
  if (!tctx) return false;
  tctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  const pad = 24 * dpr;
  const fit = Math.min(
    (canvas.width - pad * 2) / docW,
    (canvas.height - pad * 2) / docH,
    1,
  );
  const scale = fit * Math.max(0.05, Math.min(32, viewZoom));
  const dw = docW * scale;
  const dh = docH * scale;
  const ox = (canvas.width - dw) / 2;
  const oy = (canvas.height - dh) / 2;
  ctx.drawImage(tmp, 0, 0, width, height, ox, oy, dw, dh);
  ctx.strokeStyle = '#888';
  ctx.lineWidth = dpr;
  ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
  return true;
}