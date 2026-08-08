/**
 * `@psyclone/gpu` — layer 1 of `03` §2's cake, and a leaf.
 *
 * Phase 1: capability probe (P0-25) + `GpuBackend` (P1-09/10), atlas (P1-11),
 * depth-dependent targets (P1-19). Shaders live under `shaders/` (P1-12/13).
 *
 * ADR-004 settled WebGPU-primary with an in-house abstraction rather than `wgpu`.
 * Do not relitigate (CLAUDE.md §9).
 */

export { ATLAS_PAGE_SIZE } from './constants.js';
export { COMPUTE_KERNELS, selectKernelPath } from './compute.js';
export type { ComputeKernelDesc } from './compute.js';
export { formatProbeReport, probeGpu, summarizeProbe } from './probe.js';
export type {
  AdapterInfo,
  FormatCapability,
  GpuBackendKind as ProbeBackendKind,
  GpuLadderStep,
  GpuProbeResult,
  LadderRungResult,
  ProbeOptions,
  RenderTargetFormats,
  TimestampQuerySupport,
  WebGl2Probe,
  WebGpuProbe,
} from './probe.js';

export {
  TextureUsage,
  assertNotSrgbDocumentFormat,
  shaderKeyId,
} from './backend.js';
export type {
  BufferDesc,
  BufferHandle,
  FrameToken,
  GpuBackend,
  GpuBackendKind,
  GpuCaps,
  LostReason,
  PipelineHandle,
  PresentStats,
  RenderGraph,
  RenderOp,
  ShaderKey,
  TextureDesc,
  TextureHandle,
} from './backend.js';

export { webgpuFormats, webgl2Formats } from './targets.js';
export type { DocBitDepth, TargetFormats } from './targets.js';
export { PRECOMPILE_BLEND_MODES } from './webgl2/compositePass.js';

export { WebGpuBackend } from './webgpu/index.js';
export { WebGl2Backend, WEBGL2_DEGRADATION } from './webgl2/index.js';

export {
  AtlasAllocator,
  tilesPerPageEdge,
  tilesPerPage,
  pageOrigin,
  tileToPageKey,
} from './atlas/index.js';
export type {
  AtlasPage,
  AtlasPageKey,
  AtlasResident,
  AtlasSlot,
  AtlasStats,
} from './atlas/index.js';

export { countDrawOps, emptyGraph, estimateIrBytes } from './ir.js';

export { PresentPipeline } from './present.js';
export type { PresentPipelineOptions } from './present.js';
export {
  packDisplayLutRgba8,
  packIdentityLutRgba8,
  packInvertLutRgba8,
  packPosterizeLutRgba8,
  packThresholdLutRgba8,
} from './lutPack.js';
export type { DisplayLutKind } from './lutPack.js';
export { installRecovery, recreateEverything } from './recover.js';
export type { RecoverPhase, RecoverState } from './recover.js';
