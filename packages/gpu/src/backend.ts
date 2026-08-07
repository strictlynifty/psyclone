/**
 * GpuBackend — **P1-09**, `05` §9.1, ADR-004.
 *
 * Thin in-house abstraction designed around WebGPU and back-implemented on WebGL2.
 * **Never** an `*-srgb` format for document pixels (Spine C8, `05` §7.2).
 * Render-target precision is depth-dependent (A6 / ADR-026) — see `targets.ts`.
 */

import type { DocPoint, DocRect } from '@psyclone/shared-types';

/** Backend kind string. */
export type GpuBackendKind = 'webgpu' | 'webgl2';

/** Why a context was lost. */
export type LostReason = 'context-lost' | 'device-lost' | 'unknown';

/** Texture usage flags (subset of WebGPU). */
export const enum TextureUsage {
  CopySrc = 1,
  CopyDst = 2,
  TextureBinding = 4,
  RenderAttachment = 8,
}

/** Texture descriptor. Format must never be `*-srgb` for document pixels. */
export interface TextureDesc {
  readonly width: number;
  readonly height: number;
  /** WebGPU format name, e.g. `rgba8unorm`, `rgba16float`, `rgba32float`. */
  readonly format: string;
  readonly usage: number;
  readonly label?: string;
}

/** Buffer descriptor. */
export interface BufferDesc {
  readonly size: number;
  readonly usage: number;
  readonly label?: string;
}

/** Opaque texture handle. */
export interface TextureHandle {
  readonly id: number;
  readonly width: number;
  readonly height: number;
  readonly format: string;
}

/** Opaque buffer handle. */
export interface BufferHandle {
  readonly id: number;
  readonly size: number;
}

/** Shader permutation key (`05` §10.4 / ADR-019). */
export interface ShaderKey {
  readonly blendMode: number;
  readonly blendSpace: 'gamma' | 'linear';
  readonly hasBlendIf: boolean;
  readonly isClipped: boolean;
  readonly hasKnockout: boolean;
  readonly fillDiffersFromOpacity: boolean;
}

/** Pipeline handle or compiling sentinel. */
export type PipelineHandle = { readonly id: number; readonly key: ShaderKey };

/** Frame token returned by submit. */
export type FrameToken = { readonly id: number; readonly submittedAt: number };

/** Present / frame stats. */
export interface PresentStats {
  readonly drawCalls: number;
  readonly atlasPagesTouched: number;
  readonly pipelineBinds: number;
  readonly encodeMs: number;
  readonly submitMs: number;
}

/** Capability block filled at init. */
export interface GpuCaps {
  readonly maxTextureSize: number;
  readonly maxColorAttachments: number;
  readonly float32Filterable: boolean;
  readonly timestampQuery: boolean;
  readonly supportsRgba16fRender: boolean;
  readonly supportsRgba32fRender: boolean;
}

/**
 * Minimal render-graph IR for submit (`05` §8.2 shape — expanded by P1-20).
 * One submit per frame walks this list; no per-draw boundary crossing.
 */
export interface RenderGraph {
  readonly ops: readonly RenderOp[];
}

export type RenderOp =
  | {
      readonly kind: 'clear';
      readonly target: TextureHandle;
      readonly color: readonly [number, number, number, number];
    }
  | {
      readonly kind: 'blit';
      readonly src: TextureHandle;
      readonly dst: TextureHandle;
      readonly srcRect: DocRect;
      readonly dstOrigin: DocPoint;
    }
  | {
      readonly kind: 'composite';
      readonly pipeline: PipelineHandle | 'compiling';
      readonly backdrop: TextureHandle;
      readonly source: TextureHandle;
      readonly target: TextureHandle;
      readonly opacity: number;
      readonly fill: number;
    };

/**
 * The ~20-method GPU backend (`05` §9.1).
 * `submit` is the only execution entry — structural one-crossing-per-frame.
 */
export interface GpuBackend {
  readonly kind: GpuBackendKind;
  readonly caps: GpuCaps;

  init(surface: HTMLCanvasElement | OffscreenCanvas): Promise<void>;
  dispose(): void;
  isLost(): boolean;
  onContextLost(cb: (reason: LostReason) => void): void;
  onContextRestored(cb: () => void): void;

  createTexture(d: TextureDesc): TextureHandle;
  destroyTexture(t: TextureHandle): void;
  writeTexture(
    t: TextureHandle,
    r: DocRect,
    data: ArrayBufferView,
    bytesPerRow: number,
  ): void;
  readTexture(t: TextureHandle, r: DocRect): Promise<ArrayBuffer>;
  copyTexture(
    src: TextureHandle,
    srcRect: DocRect,
    dst: TextureHandle,
    dstOrigin: DocPoint,
  ): void;
  generateMips(t: TextureHandle, levels: number): void;
  createBuffer(d: BufferDesc): BufferHandle;
  destroyBuffer(b: BufferHandle): void;
  writeBuffer(b: BufferHandle, offset: number, data: ArrayBufferView): void;

  getPipeline(key: ShaderKey): PipelineHandle | 'compiling';
  precompile(keys: readonly ShaderKey[]): Promise<void>;

  submit(graph: RenderGraph): FrameToken;
  present(
    token: FrameToken,
    viewport: DocRect,
    displayLut: TextureHandle | null,
  ): void;
  stats(token: FrameToken): PresentStats;
}

/** Assert a format is not sRGB for document pixels (Spine C8). */
export function assertNotSrgbDocumentFormat(format: string): void {
  if (format.toLowerCase().includes('srgb')) {
    throw new Error(
      `document pixel format must not be sRGB (Spine C8 / 05 §7.2): got ${format}`,
    );
  }
}

/** Stable string key for pipeline cache. */
export function shaderKeyId(k: ShaderKey): string {
  return [
    k.blendMode,
    k.blendSpace,
    k.hasBlendIf ? 1 : 0,
    k.isClipped ? 1 : 0,
    k.hasKnockout ? 1 : 0,
    k.fillDiffersFromOpacity ? 1 : 0,
  ].join(':');
}