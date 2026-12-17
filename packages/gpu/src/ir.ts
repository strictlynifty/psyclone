/**
 * Render IR encode/decode surface — **P1-20**, `05` §8.2, OQ-03-02.
 *
 * Rust compositor emits a flat command list over 512×512 atlas pages; this
 * module is the TypeScript mirror the GpuBackend consumes. Wire codec with
 * `psyclone-protocol` lands when `render_ir.rs` is fully specified.
 */

import type { RenderGraph, RenderOp } from './backend.js';

/** Bytes estimate for HUD instrumentation (`05` / `08` B.4). */
export function estimateIrBytes(graph: RenderGraph): number {
  // Rough: 32 bytes header + 48 bytes per op (handles + rects).
  return 32 + graph.ops.length * 48;
}

/** Count draw-like ops for per-frame size instrumentation. */
export function countDrawOps(ops: readonly RenderOp[]): number {
  return ops.filter((o) => o.kind === 'composite' || o.kind === 'blit').length;
}

/** Empty graph — useful for headless / lost-context frames. */
export function emptyGraph(): RenderGraph {
  return { ops: [] };
}
