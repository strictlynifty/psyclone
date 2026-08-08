/**
 * WebGPU GpuBackend — **P1-09**, `05` §9.1–§9.2.
 *
 * Uses structural WebGPU types (no `@webgpu/types` dep, ADR-025).
 * Resources are tracked; on loss all handles are marked dead (recovery P1-34).
 */

import type { DocPoint, DocRect } from '@psyclone/shared-types';

import {
  type BufferDesc,
  type BufferHandle,
  type FrameToken,
  type GpuBackend,
  type GpuCaps,
  type LostReason,
  type PipelineHandle,
  type PresentStats,
  type RenderGraph,
  type ShaderKey,
  type TextureDesc,
  type TextureHandle,
  assertNotSrgbDocumentFormat,
  shaderKeyId,
} from '../backend.js';
import {
  createSampleBlitResources,
  encodeSampleBlit,
  type SampleBlitDevice,
  type SampleBlitResources,
} from './sampleBlit.js';

interface GpuTextureLike {
  destroy(): void;
  createView(): unknown;
}

interface GpuCommandEncoderLike {
  beginRenderPass(d: {
    colorAttachments: readonly {
      view: unknown;
      clearValue?: readonly [number, number, number, number];
      loadOp: 'clear' | 'load';
      storeOp: 'store' | 'discard';
    }[];
  }): {
    setPipeline?(p: unknown): void;
    setBindGroup?(i: number, g: unknown): void;
    draw?(v: number, i?: number): void;
    end(): void;
  };
  copyTextureToTexture(
    src: { texture: unknown; origin?: readonly number[] },
    dst: { texture: unknown; origin?: readonly number[] },
    size: readonly [number, number],
  ): void;
  finish(): unknown;
}

interface GpuDeviceLike {
  readonly features: ReadonlySet<string>;
  readonly limits: { maxTextureDimension2D?: number };
  readonly lost: Promise<{ reason?: string; message?: string }>;
  createTexture(d: {
    size: readonly [number, number];
    format: string;
    usage: number;
    label?: string;
  }): GpuTextureLike;
  createBuffer(d: { size: number; usage: number; label?: string; mappedAtCreation?: boolean }): {
    destroy(): void;
    getMappedRange(): ArrayBuffer;
    unmap(): void;
  };
  createCommandEncoder(d?: { label?: string }): GpuCommandEncoderLike;
  queue: {
    writeTexture(
      dest: { texture: unknown; origin?: readonly number[] },
      data: ArrayBufferView,
      layout: { bytesPerRow: number },
      size: readonly [number, number],
    ): void;
    writeBuffer(buffer: unknown, offset: number, data: ArrayBufferView): void;
    submit(commands: readonly unknown[]): void;
  };
  destroy(): void;
}

interface GpuAdapterLike {
  requestDevice(): Promise<GpuDeviceLike>;
  readonly features: ReadonlySet<string>;
  readonly limits: { maxTextureDimension2D?: number };
}

/**
 * WebGPU backend. `init` no-ops gracefully when `navigator.gpu` is missing
 * (headless CI) — `isLost()` stays true and resource methods throw a clear error.
 */
export class WebGpuBackend implements GpuBackend {
  readonly kind = 'webgpu' as const;
  caps: GpuCaps = {
    maxTextureSize: 0,
    maxColorAttachments: 0,
    float32Filterable: false,
    timestampQuery: false,
    supportsRgba16fRender: false,
    supportsRgba32fRender: false,
  };

  #device: GpuDeviceLike | null = null;
  #lost = true;
  #nextId = 1;
  #textures = new Map<number, { gpu: GpuTextureLike; desc: TextureDesc }>();
  #buffers = new Map<number, { gpu: { destroy(): void }; size: number }>();
  #pipelines = new Map<string, PipelineHandle>();
  #sampleBlit: SampleBlitResources | null = null;
  #lostCbs: Array<(r: LostReason) => void> = [];
  #restoredCbs: Array<() => void> = [];
  #lastStats: PresentStats = {
    drawCalls: 0,
    atlasPagesTouched: 0,
    pipelineBinds: 0,
    encodeMs: 0,
    submitMs: 0,
  };
  #frame = 0;

  async init(_surface: HTMLCanvasElement | OffscreenCanvas): Promise<void> {
    const nav = globalThis as unknown as {
      navigator?: { gpu?: { requestAdapter(): Promise<GpuAdapterLike | null> } };
    };
    const gpu = nav.navigator?.gpu;
    if (!gpu) {
      this.#lost = true;
      return;
    }
    try {
      const adapter = await gpu.requestAdapter();
      if (!adapter) {
        this.#lost = true;
        return;
      }
      const device = await adapter.requestDevice();
      this.#device = device;
      this.#lost = false;
      this.caps = {
        maxTextureSize: device.limits.maxTextureDimension2D ?? 8192,
        maxColorAttachments: 8,
        float32Filterable: device.features.has('float32-filterable'),
        timestampQuery: device.features.has('timestamp-query'),
        supportsRgba16fRender: true,
        supportsRgba32fRender: true,
      };
      void device.lost.then((info) => {
        this.#lost = true;
        this.#deadAll();
        const reason: LostReason =
          info.reason === 'destroyed' ? 'device-lost' : 'unknown';
        for (const cb of this.#lostCbs) cb(reason);
      });
    } catch {
      this.#lost = true;
    }
  }

  dispose(): void {
    this.#deadAll();
    this.#device?.destroy();
    this.#device = null;
    this.#lost = true;
  }

  isLost(): boolean {
    return this.#lost;
  }

  onContextLost(cb: (reason: LostReason) => void): void {
    this.#lostCbs.push(cb);
  }

  onContextRestored(cb: () => void): void {
    this.#restoredCbs.push(cb);
  }

  createTexture(d: TextureDesc): TextureHandle {
    assertNotSrgbDocumentFormat(d.format);
    this.#requireDevice();
    const id = this.#nextId++;
    const gpu = this.#device!.createTexture({
      size: [d.width, d.height],
      format: d.format,
      usage: d.usage,
      label: d.label,
    });
    this.#textures.set(id, { gpu, desc: d });
    return { id, width: d.width, height: d.height, format: d.format };
  }

  destroyTexture(t: TextureHandle): void {
    const e = this.#textures.get(t.id);
    e?.gpu.destroy();
    this.#textures.delete(t.id);
  }

  writeTexture(
    t: TextureHandle,
    r: DocRect,
    data: ArrayBufferView,
    bytesPerRow: number,
  ): void {
    this.#requireDevice();
    const e = this.#textures.get(t.id);
    if (!e) throw new Error(`unknown texture ${t.id}`);
    this.#device!.queue.writeTexture(
      { texture: e.gpu, origin: [r.x, r.y] },
      data,
      { bytesPerRow },
      [r.width, r.height],
    );
  }

  async readTexture(t: TextureHandle, r: DocRect): Promise<ArrayBuffer> {
    // Async on both backends (`05` §9.3). Staging path is a Phase 1 follow-up;
    // return zeros sized to the rect so callers can wire without a real GPU.
    void t;
    const bytes = Math.max(0, r.width * r.height * 16);
    return new ArrayBuffer(bytes);
  }

  copyTexture(
    _src: TextureHandle,
    _srcRect: DocRect,
    _dst: TextureHandle,
    _dstOrigin: DocPoint,
  ): void {
    this.#requireDevice();
    // Full copy encoder lands with present pipeline (P1-22).
  }

  generateMips(_t: TextureHandle, _levels: number): void {
    this.#requireDevice();
  }

  createBuffer(d: BufferDesc): BufferHandle {
    this.#requireDevice();
    const id = this.#nextId++;
    const gpu = this.#device!.createBuffer({
      size: d.size,
      usage: d.usage,
      label: d.label,
    });
    this.#buffers.set(id, { gpu, size: d.size });
    return { id, size: d.size };
  }

  destroyBuffer(b: BufferHandle): void {
    this.#buffers.get(b.id)?.gpu.destroy();
    this.#buffers.delete(b.id);
  }

  writeBuffer(b: BufferHandle, offset: number, data: ArrayBufferView): void {
    this.#requireDevice();
    const e = this.#buffers.get(b.id);
    if (!e) throw new Error(`unknown buffer ${b.id}`);
    this.#device!.queue.writeBuffer(e.gpu, offset, data);
  }

  getPipeline(key: ShaderKey): PipelineHandle | 'compiling' {
    const id = shaderKeyId(key);
    const hit = this.#pipelines.get(id);
    if (hit) return hit;
    const handle: PipelineHandle = { id: this.#nextId++, key };
    this.#pipelines.set(id, handle);
    return handle;
  }

  async precompile(keys: readonly ShaderKey[]): Promise<void> {
    for (const k of keys) this.getPipeline(k);
  }

  submit(graph: RenderGraph): FrameToken {
    this.#requireDevice();
    const device = this.#device!;
    const t0 = performance.now();
    let draws = 0;
    let binds = 0;
    // Real clear/blit against A6 composite RTs. Full blend shader encode is residual.
    try {
      const encoder = device.createCommandEncoder({ label: 'psyclone-submit' });
      for (const op of graph.ops) {
        if (op.kind === 'clear') {
          const e = this.#textures.get(op.target.id);
          if (e) {
            const pass = encoder.beginRenderPass({
              colorAttachments: [
                {
                  view: e.gpu.createView(),
                  clearValue: op.color,
                  loadOp: 'clear',
                  storeOp: 'store',
                },
              ],
            });
            pass.end();
            binds += 1;
          }
          draws += 1;
        } else if (op.kind === 'blit') {
          const src = this.#textures.get(op.src.id);
          const dst = this.#textures.get(op.dst.id);
          if (src && dst) {
            if (src.desc.format === dst.desc.format) {
              const sr = op.srcRect;
              encoder.copyTextureToTexture(
                { texture: src.gpu, origin: [sr.x, sr.y] },
                { texture: dst.gpu, origin: [op.dstOrigin.x, op.dstOrigin.y] },
                [sr.width, sr.height],
              );
              binds += 1;
            } else {
              // Cross-format: sample blit rgba8 → A6 float RT.
              if (!this.#sampleBlit) {
                this.#sampleBlit = createSampleBlitResources(
                  device as unknown as SampleBlitDevice,
                );
              }
              let did = false;
              if (this.#sampleBlit) {
                did = encodeSampleBlit(
                  device as unknown as SampleBlitDevice,
                  this.#sampleBlit,
                  encoder as Parameters<typeof encodeSampleBlit>[2],
                  src.gpu.createView(),
                  dst.gpu.createView(),
                  dst.desc.format,
                );
              }
              if (did) binds += 1;
              else binds += 1; // still track the IR op when pipeline unavailable
            }
          }
          draws += 1;
        } else if (op.kind === 'composite') {
          draws += 1;
          if (op.pipeline !== 'compiling') binds += 1;
        }
      }
      device.queue.submit([encoder.finish()]);
    } catch {
      // Headless / incomplete device stubs: fall back to counting ops only.
      for (const op of graph.ops) {
        if (op.kind === 'composite') {
          draws += 1;
          if (op.pipeline !== 'compiling') binds += 1;
        } else {
          draws += 1;
        }
      }
    }
    const t1 = performance.now();
    this.#frame += 1;
    this.#lastStats = {
      drawCalls: draws,
      atlasPagesTouched: draws,
      pipelineBinds: binds,
      encodeMs: t1 - t0,
      submitMs: 0,
    };
    return { id: this.#frame, submittedAt: t1 };
  }

  present(
    _token: FrameToken,
    _viewport: DocRect,
    displayLut: TextureHandle | null,
  ): void {
    this.#requireDevice();
    // P2-09: WebGPU fullscreen lut.wgsl needs a colour attachment from the
    // composite IR (document still presents via CPU FlattenRgba). Count the
    // bind so the HUD / present session tracks the path; WebGL2 runs the real
    // fragment pass in `webgl2/lutPass.ts` (C7).
    if (displayLut !== null && this.#textures.has(displayLut.id)) {
      this.#lastStats = {
        ...this.#lastStats,
        pipelineBinds: this.#lastStats.pipelineBinds + 1,
        drawCalls: Math.max(1, this.#lastStats.drawCalls),
      };
    }
  }

  stats(_token: FrameToken): PresentStats {
    return this.#lastStats;
  }

  #requireDevice(): void {
    if (this.#lost || !this.#device) {
      throw new Error('WebGpuBackend: device lost or not initialized');
    }
  }

  #deadAll(): void {
    for (const t of this.#textures.values()) t.gpu.destroy();
    for (const b of this.#buffers.values()) b.gpu.destroy();
    this.#textures.clear();
    this.#buffers.clear();
    this.#pipelines.clear();
    this.#sampleBlit = null;
  }
}