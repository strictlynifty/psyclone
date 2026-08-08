/**
 * Present session — wires P1-22 PresentPipeline into the shell frame loop.
 *
 * The document canvas keeps a 2D context for interactive paint (cannot share a
 * WebGL2 context on the same element). GPU work runs on a dedicated surface so
 * Electron/desktop can exercise the real WebGPU→WebGL2 ladder and feed the
 * frame recorder / HUD sparkline without fighting the paint path.
 *
 * Spec: 05 §9, P1-22, Spine C7 (WebGL2 fallback mandatory).
 *
 * When this session is running, PerfHudHost must pass `driveFrameRing: false`
 * so the two loops do not fight over the ring (see perfHud.ts note).
 */

import { beginFrame, frameRecorder } from '@psyclone/core-bindings';
import {
  PresentPipeline,
  TextureUsage,
  WebGl2Backend,
  WebGpuBackend,
  packDisplayLutRgba8,
  webgpuFormats,
  webgl2Formats,
  type DisplayLutKind,
  type DocBitDepth,
  type GpuBackend,
  type PresentStats,
  type RenderGraph,
  type TextureHandle,
} from '@psyclone/gpu';

export type PresentBackendKind = 'webgpu' | 'webgl2' | 'cpu';

export interface PresentSessionInfo {
  readonly kind: PresentBackendKind;
  readonly lastStats: PresentStats;
  readonly frames: number;
  /** Spine A6 / ADR-026 document depth driving composite RT selection. */
  readonly docBitDepth: DocBitDepth;
  /** Logical composite RT format name for the active backend. */
  readonly compositeFormat: string;
}

let pipeline: PresentPipeline | null = null;
let surface: OffscreenCanvas | HTMLCanvasElement | null = null;
let kind: PresentBackendKind = 'cpu';
let raf = 0;
let idleTimer = 0;
let running = false;
let frames = 0;
let lastStats: PresentStats = {
  drawCalls: 0,
  atlasPagesTouched: 0,
  pipelineBinds: 0,
  encodeMs: 0,
  submitMs: 0,
};
let lastLabel = 'cpu composite';
/** P5-09 / A6: document working bit depth for composite RT labels + graph targets. */
let docBitDepth: DocBitDepth = 8;
/**
 * Active leaf blend mode index for GPU composite IR (**05** §2.1).
 * Present still FlattenRgba for document canvas; this drives the A6 composite op.
 */
let compositeBlendMode = 0;
/** Live composite RT allocated at A6 format for the active GPU backend. */
let compositeRt: TextureHandle | null = null;
let compositeRtKey = '';
/** FlattenRgba document source (rgba8unorm) for blit into composite RT. */
let documentSrc: TextureHandle | null = null;
let documentSrcW = 0;
let documentSrcH = 0;
/** Transparent black backdrop (same format as A6 RT) for normal composite IR. */
let compositeBackdrop: TextureHandle | null = null;
let compositeBackdropKey = '';
/** P2-09: display LUT kind bound to GPU TEXTURE1 (CPU flatten is separate). */
let lutKind: DisplayLutKind = 'none';
let lutParam = 0;
let displayLut: TextureHandle | null = null;
let lutKey = '';

const COMPOSITE_RT_SIZE = 256;

function compositeFormatFor(kindNow: PresentBackendKind, depth: DocBitDepth): string {
  if (kindNow === 'webgpu') return webgpuFormats(depth).composite;
  if (kindNow === 'webgl2') return webgl2Formats(depth).composite;
  return 'rgba8unorm'; // CPU present path
}

function refreshPresentLabel(): void {
  const fmt = compositeFormatFor(kind, docBitDepth);
  if (kind === 'cpu') {
    lastLabel = `cpu composite · A6 doc ${docBitDepth}-bit (present RGBA8)`;
  } else if (kind === 'webgpu') {
    lastLabel = `WebGPU present · A6 composite ${fmt} (${docBitDepth}-bit)`;
  } else {
    lastLabel = `WebGL2 present · A6 composite ${fmt} (${docBitDepth}-bit)`;
  }
}

/**
 * Ensure a colour attachment exists at the A6 composite format for the current
 * document depth. Recreates when bit depth or backend kind changes.
 */
function ensureCompositeRt(): TextureHandle | null {
  if (!pipeline || kind === 'cpu') return null;
  const format = compositeFormatFor(kind, docBitDepth);
  const key = `${kind}:${format}:${COMPOSITE_RT_SIZE}`;
  if (compositeRt && compositeRtKey === key) return compositeRt;
  if (compositeRt) {
    try {
      pipeline.backend.destroyTexture(compositeRt);
    } catch {
      // lost / already destroyed
    }
    compositeRt = null;
  }
  try {
    compositeRt = pipeline.backend.createTexture({
      width: COMPOSITE_RT_SIZE,
      height: COMPOSITE_RT_SIZE,
      format,
      usage: TextureUsage.RenderAttachment | TextureUsage.TextureBinding | TextureUsage.CopySrc,
      label: `a6-composite-${docBitDepth}`,
    });
    compositeRtKey = key;
    return compositeRt;
  } catch {
    compositeRt = null;
    compositeRtKey = '';
    return null;
  }
}

function destroyCompositeRt(): void {
  if (compositeRt && pipeline) {
    try {
      pipeline.backend.destroyTexture(compositeRt);
    } catch {
      // ignore
    }
  }
  compositeRt = null;
  compositeRtKey = '';
}

function destroyDocumentSrc(): void {
  if (documentSrc && pipeline) {
    try {
      pipeline.backend.destroyTexture(documentSrc);
    } catch {
      // ignore
    }
  }
  documentSrc = null;
  documentSrcW = 0;
  documentSrcH = 0;
}

function destroyCompositeBackdrop(): void {
  if (compositeBackdrop && pipeline) {
    try {
      pipeline.backend.destroyTexture(compositeBackdrop);
    } catch {
      /* ignore */
    }
  }
  compositeBackdrop = null;
  compositeBackdropKey = '';
}

function ensureCompositeBackdrop(format: string): TextureHandle | null {
  if (!pipeline || kind === 'cpu') return null;
  const key = `${kind}:${format}:${COMPOSITE_RT_SIZE}`;
  if (compositeBackdrop && compositeBackdropKey === key) return compositeBackdrop;
  destroyCompositeBackdrop();
  try {
    compositeBackdrop = pipeline.backend.createTexture({
      width: COMPOSITE_RT_SIZE,
      height: COMPOSITE_RT_SIZE,
      format,
      usage:
        TextureUsage.RenderAttachment |
        TextureUsage.TextureBinding |
        TextureUsage.CopySrc |
        TextureUsage.CopyDst,
      label: 'a6-composite-backdrop',
    });
    compositeBackdropKey = key;
    return compositeBackdrop;
  } catch {
    compositeBackdrop = null;
    compositeBackdropKey = '';
    return null;
  }
}

/**
 * Document bit depth for Spine A6 composite RT selection (**P5-09**).
 * Call when Image ▸ Mode bits/channel changes. Recreates composite RT on next
 * frame; labels track immediately.
 */
export function setPresentDocBitDepth(depth: DocBitDepth): void {
  if (depth !== 8 && depth !== 16 && depth !== 32) return;
  if (docBitDepth === depth) return;
  docBitDepth = depth;
  // Force RT recreate on next ensure (format may change).
  compositeRtKey = '';
  refreshPresentLabel();
}

export function presentDocBitDepth(): DocBitDepth {
  return docBitDepth;
}

/**
 * Set GPU composite IR blend mode from a PSD 4CC or numeric index.
 * Call when the active layer's blend mode changes (Layers panel / commands).
 */
export function setPresentCompositeBlendMode(mode: number | string): void {
  if (typeof mode === 'number') {
    if (mode >= 0 && mode <= 26 && Number.isFinite(mode)) {
      compositeBlendMode = Math.floor(mode);
    }
    return;
  }
  // Lazy import avoided — map common keys inline to keep present hot path light.
  const key = mode.padEnd(4, ' ').slice(0, 4);
  const table: Record<string, number> = {
    norm: 0,
    diss: 1,
    dark: 2,
    'mul ': 3,
    idiv: 4,
    lbrn: 5,
    dkCl: 6,
    lite: 7,
    scrn: 8,
    'div ': 9,
    lddg: 10,
    lgCl: 11,
    over: 12,
    sLit: 13,
    hLit: 14,
    vLit: 15,
    lLit: 16,
    pLit: 17,
    hMix: 18,
    diff: 19,
    smud: 20,
    fsub: 21,
    fdiv: 22,
    'hue ': 23,
    'sat ': 24,
    colr: 25,
    'lum ': 26,
  };
  compositeBlendMode = table[key] ?? 0;
}

export function presentCompositeBlendMode(): number {
  return compositeBlendMode;
}

function msToUs(ms: number): number {
  return Math.round(ms * 1000);
}

function destroyDisplayLut(): void {
  if (displayLut && pipeline) {
    try {
      pipeline.backend.destroyTexture(displayLut);
    } catch {
      /* lost */
    }
  }
  displayLut = null;
  lutKey = '';
}

/** Sync present-session display LUT with Image ▸ Invert Preview. */
export function setPresentDisplayInvert(enabled: boolean): void {
  setPresentDisplayLut(enabled ? 'invert' : 'none', 0);
}

/** Bind invert / posterize / threshold LUT for GPU present (**P2-09 / P3-19**). */
export function setPresentDisplayLut(kindIn: DisplayLutKind, param = 0): void {
  lutKind = kindIn;
  lutParam = param;
  const key = `${kindIn}:${param}`;
  if (key !== lutKey) destroyDisplayLut();
}

/** Current display LUT kind (for skipping GPU source upload when idle). */
export function presentDisplayLutKind(): DisplayLutKind {
  return lutKind;
}

function ensureDisplayLut(): TextureHandle | null {
  if (lutKind === 'none' || !pipeline || pipeline.isLost) return null;
  const key = `${lutKind}:${lutParam}`;
  if (displayLut && lutKey === key) return displayLut;
  destroyDisplayLut();
  const packed = packDisplayLutRgba8(lutKind, lutParam);
  if (!packed) return null;
  try {
    const tex = pipeline.backend.createTexture({
      width: 256,
      height: 1,
      format: 'rgba8unorm',
      usage: TextureUsage.CopyDst | TextureUsage.TextureBinding,
      label: `display-lut-${lutKind}`,
    });
    pipeline.backend.writeTexture(
      tex,
      { x: 0, y: 0, width: 256, height: 1 },
      packed,
      256 * 4,
    );
    displayLut = tex;
    lutKey = key;
    return tex;
  } catch {
    return null;
  }
}

function clearGraph(): RenderGraph {
  // A6: clear composite RT + transparent backdrop, feed document via blit and
  // normal-mode composite IR (WebGL2 encodes real normal blend; WebGPU sample-blits).
  // Full 27-mode GPU encode remains residual. Document storage is never *-srgb (C8).
  const rt = ensureCompositeRt();
  const format = compositeFormatFor(kind, docBitDepth);
  const target: TextureHandle = rt ?? {
    id: 0,
    width: COMPOSITE_RT_SIZE,
    height: COMPOSITE_RT_SIZE,
    format,
  };
  const backdrop = ensureCompositeBackdrop(format);
  const ops: RenderGraph['ops'][number][] = [
    {
      kind: 'clear',
      target,
      color: [0.12, 0.12, 0.14, 1],
    },
  ];
  if (backdrop) {
    ops.push({
      kind: 'clear',
      target: backdrop,
      color: [0, 0, 0, 0],
    });
  }
  if (documentSrc && rt) {
    const w = Math.min(documentSrcW, COMPOSITE_RT_SIZE, documentSrc.width);
    const h = Math.min(documentSrcH, COMPOSITE_RT_SIZE, documentSrc.height);
    if (w > 0 && h > 0) {
      // Cross-format document → A6 RT (WebGL2 sample-blit / WebGPU sampleBlit).
      ops.push({
        kind: 'blit',
        src: documentSrc,
        dst: rt,
        srcRect: { x: 0, y: 0, width: w, height: h },
        dstOrigin: { x: 0, y: 0 },
      });
      // Normal composite IR over transparent backdrop (exercises composite op).
      if (backdrop && pipeline) {
        const pipe = pipeline.backend.getPipeline({
          blendMode: compositeBlendMode,
          blendSpace: docBitDepth === 32 ? 'linear' : 'gamma',
          hasBlendIf: false,
          isClipped: false,
          hasKnockout: false,
          fillDiffersFromOpacity: false,
        });
        ops.push({
          kind: 'composite',
          pipeline: pipe,
          backdrop,
          source: documentSrc,
          target: rt,
          opacity: 1,
          fill: 1,
        });
      }
    }
  }
  return { ops };
}

async function createBackend(): Promise<{ backend: GpuBackend; kind: PresentBackendKind } | null> {
  // Prefer WebGPU when the host exposes it (desktop with flags / future Chromium).
  if (typeof navigator !== 'undefined' && 'gpu' in navigator && navigator.gpu) {
    try {
      const gpu = new WebGpuBackend();
      const c =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(256, 256)
          : (() => {
              const el = document.createElement('canvas');
              el.width = 256;
              el.height = 256;
              return el;
            })();
      await gpu.init(c);
      if (!gpu.isLost()) {
        surface = c;
        return { backend: gpu, kind: 'webgpu' };
      }
      gpu.dispose();
    } catch {
      // fall through to WebGL2
    }
  }

  try {
    const gl2 = new WebGl2Backend();
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    // Keep off-DOM; present still exercises the GL context.
    c.style.cssText =
      'position:fixed;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none';
    if (typeof document !== 'undefined' && document.body) {
      document.body.appendChild(c);
    }
    await gl2.init(c);
    if (!gl2.isLost()) {
      surface = c;
      return { backend: gl2, kind: 'webgl2' };
    }
    gl2.dispose();
    c.remove();
  } catch {
    // CPU only
  }
  return null;
}

function scheduleNext(): void {
  if (!running) return;
  const interactive = typeof document === 'undefined' || document.hasFocus?.() !== false;
  if (interactive) {
    raf = requestAnimationFrame(tick);
  } else {
    idleTimer = window.setTimeout(() => {
      idleTimer = 0;
      raf = requestAnimationFrame(tick);
    }, 64);
  }
}

function tick(nowMs: number): void {
  if (!running) return;
  // P0-19 per-frame counter re-arm (same duty as HUD when driveFrameRing was on).
  beginFrame();
  // Open the frame ring so HUD / benches see live present times even when
  // the user has not toggled the HUD (P1-22 owns the ring).
  if (frameRecorder.isOpen) {
    frameRecorder.endFrame(msToUs(nowMs));
  }
  frameRecorder.beginFrame(frames, msToUs(nowMs));

  if (pipeline && !pipeline.isLost) {
    try {
      const lut = ensureDisplayLut();
      lastStats = pipeline.frame(
        clearGraph(),
        { x: 0, y: 0, width: 256, height: 256 },
        lut,
      );
    } catch {
      // Backend lost mid-frame — degrade silently; CPU canvas still works.
      lastStats = {
        drawCalls: 0,
        atlasPagesTouched: 0,
        pipelineBinds: 0,
        encodeMs: 0,
        submitMs: 0,
      };
    }
  } else {
    // CPU composite path still records a frame so the sparkline is live.
    lastStats = {
      drawCalls: 1,
      atlasPagesTouched: 0,
      pipelineBinds: 0,
      encodeMs: 0,
      submitMs: performance.now() - nowMs,
    };
  }

  frameRecorder.withCurrent((rec) => {
    rec.drawCalls = lastStats.drawCalls;
    rec.tilesComposited = lastStats.atlasPagesTouched;
  });

  const t1 = performance.now();
  frameRecorder.endFrame(msToUs(t1));
  frames += 1;
  scheduleNext();
}

/**
 * Start the GPU present ladder once per app lifetime.
 * Safe to call multiple times; subsequent calls are no-ops until stop.
 */
export function startPresentSession(): void {
  if (running) return;
  running = true;
  void createBackend().then((created) => {
    if (!running) {
      created?.backend.dispose();
      return;
    }
    if (created) {
      pipeline = new PresentPipeline({ backend: created.backend });
      kind = created.kind;
      refreshPresentLabel();
      console.info(`[psyclone] present session: ${lastLabel}`);
    } else {
      kind = 'cpu';
      refreshPresentLabel();
      console.info(`[psyclone] present session: ${lastLabel}`);
    }
    raf = requestAnimationFrame(tick);
  });
}

export function stopPresentSession(): void {
  running = false;
  if (raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = 0;
  }
  destroyDocumentSrc();
  destroyCompositeBackdrop();
  destroyCompositeRt();
  destroyDisplayLut();
  lutKind = 'none';
  lutParam = 0;
  pipeline?.dispose();
  pipeline = null;
  if (surface && 'remove' in surface && typeof (surface as HTMLCanvasElement).remove === 'function') {
    (surface as HTMLCanvasElement).remove();
  }
  surface = null;
  kind = 'cpu';
}

export function presentSessionInfo(): PresentSessionInfo {
  return {
    kind,
    lastStats,
    frames,
    docBitDepth,
    compositeFormat: compositeFormatFor(kind, docBitDepth),
  };
}

export function presentSessionLabel(): string {
  return lastLabel;
}

/**
 * Feed FlattenRgba document pixels into GPU present (**P2-09** LUT + A6 blit IR).
 * - WebGL2: also uploads LUT pass source when available.
 * - Both backends: maintains rgba8unorm document source for blit into composite RT.
 */
export function uploadPresentDocumentSource(
  rgba: ArrayBufferView,
  width: number,
  height: number,
): void {
  if (!pipeline || pipeline.isLost || kind === 'cpu') return;
  if (width < 1 || height < 1) return;
  // WebGL2 LUT path (C7) when display LUT is active.
  if (kind === 'webgl2') {
    const backend = pipeline.backend as {
      setLutSourcePixels?: (d: ArrayBufferView, w: number, h: number) => void;
    };
    try {
      backend.setLutSourcePixels?.(rgba, width, height);
    } catch {
      /* optional */
    }
  }
  // Document source texture for clear+blit composite IR exercise.
  try {
    const w = Math.min(width, COMPOSITE_RT_SIZE);
    const h = Math.min(height, COMPOSITE_RT_SIZE);
    if (
      !documentSrc ||
      documentSrc.width < w ||
      documentSrc.height < h
    ) {
      destroyDocumentSrc();
      documentSrc = pipeline.backend.createTexture({
        width: w,
        height: h,
        format: 'rgba8unorm',
        usage:
          TextureUsage.CopyDst |
          TextureUsage.CopySrc |
          TextureUsage.TextureBinding |
          TextureUsage.RenderAttachment,
        label: 'present-document-src',
      });
    }
    if (documentSrc) {
      // Upload a top-left crop when source is larger than RT.
      const bytesPerRow = width * 4;
      // writeTexture expects tightly packed crop — copy row-by-row if needed.
      if (w === width && h === height) {
        pipeline.backend.writeTexture(
          documentSrc,
          { x: 0, y: 0, width: w, height: h },
          rgba,
          bytesPerRow,
        );
      } else {
        const tight = new Uint8Array(w * h * 4);
        const src = new Uint8Array(
          (rgba as ArrayBufferView).buffer,
          (rgba as ArrayBufferView).byteOffset,
          (rgba as ArrayBufferView).byteLength,
        );
        for (let y = 0; y < h; y++) {
          const so = y * width * 4;
          const doff = y * w * 4;
          tight.set(src.subarray(so, so + w * 4), doff);
        }
        pipeline.backend.writeTexture(
          documentSrc,
          { x: 0, y: 0, width: w, height: h },
          tight,
          w * 4,
        );
      }
      documentSrcW = w;
      documentSrcH = h;
    }
  } catch {
    /* lost mid-upload */
  }
}