/**
 * `@psyclone/gpu` — layer 1 of `03` §2's cake, and a leaf.
 *
 * Phase 0 ships **P0-25** only: the capability probe. The ~20-method `GpuBackend`
 * (`05` §9.1), its WebGPU and WebGL2 implementations, the 512×512 atlas allocator and
 * the shader library are Phase 1 — `09` §4's Phase 0 scope-out is explicit: "Any GPU
 * work beyond a capability probe."
 *
 * ADR-004 settled WebGPU-primary with an in-house abstraction rather than `wgpu`. Do
 * not relitigate (CLAUDE.md §9).
 */

export { ATLAS_PAGE_SIZE } from './constants.js';
export { formatProbeReport, probeGpu, summarizeProbe } from './probe.js';
export type {
  AdapterInfo,
  FormatCapability,
  GpuBackendKind,
  GpuLadderStep,
  GpuProbeResult,
  LadderRungResult,
  ProbeOptions,
  RenderTargetFormats,
  TimestampQuerySupport,
  WebGl2Probe,
  WebGpuProbe,
} from './probe.js';
