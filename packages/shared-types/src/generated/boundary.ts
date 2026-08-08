// GENERATED FILE — DO NOT EDIT.
// Source: crates/psyclone-protocol. Regenerate with `pnpm codegen:types`.
// Spec: 03-Architecture-Overview.md §6.7. CI fails if this file differs from a
// fresh generation, exactly like a checked-in lockfile.

import type { BoundaryClass } from './BoundaryClass';

/**
 * 08 §B.4.5's per-frame crossing budgets: "≤ 32 JS↔WASM crossings per frame
 * on the interaction path; ≤ 8 worker messages per frame; ≤ 4 renderer↔main
 * IPC round trips per frame", to be tuned against measurement rather than
 * defended (OQ-08-07). Batch operations count as ONE crossing regardless of
 * how many tiles they cover.
 */
export const PER_FRAME_CROSSING_BUDGET: Readonly<Record<BoundaryClass, number>> = {
  jsWasm: 32,
  workerMessage: 8,
  mainIpc: 4,
};

/** One instrumented crossing site. */
export interface BoundarySite {
  /** The exported name — also the site string the counter is called with. */
  readonly name: string;
  /** Which boundary it crosses. */
  readonly cls: BoundaryClass;
  /** `#[wasm_bindgen(start)]`: runs once at instantiation, not a countable
   *  crossing. */
  readonly lifecycle: boolean;
}

/**
 * Every `#[wasm_bindgen]` export, scanned out of
 * `crates/psyclone-wasm/src/lib.rs` by `crates/psyclone-protocol/build.rs`.
 * A new export appears here on the next build with no edit anywhere — which
 * is what stops one escaping instrumentation (08 §B.4.5, P0-19).
 */
export const BOUNDARY_SITES: readonly BoundarySite[] = [
  { name: 'start', cls: 'jsWasm', lifecycle: true },
  { name: 'psy_version_banner', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_protocol_version', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_query', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_submit', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_paint_ensure', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_play_action', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_artboard_op', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_shape_text', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_resolve_fallback', cls: 'jsWasm', lifecycle: false },
  { name: 'memory_epoch', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_lease_open', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_lease_release', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_open_lease_count', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_scratch_reserve', cls: 'jsWasm', lifecycle: false },
  { name: 'scratch_ptr', cls: 'jsWasm', lifecycle: false },
  { name: 'scratch_len', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_scratch_fill', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_crossings', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_perf_frame', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_perf_drain', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_perf_reset', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_log_drain', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_log_set_level', cls: 'jsWasm', lifecycle: false },
  { name: 'psy_log_pending', cls: 'jsWasm', lifecycle: false },
  { name: '__test_log', cls: 'jsWasm', lifecycle: false },
  { name: '__test_panic', cls: 'jsWasm', lifecycle: false },
];

/** Whether the build could read the wasm boundary source at all. */
export const BOUNDARY_SCAN_OK = true;

/** Exports the scan found without a counter increment. Empty on a healthy
 *  build; `crates/psyclone-protocol/tests/boundary_instrumentation.rs` is
 *  what fails when it is not. */
export const UNINSTRUMENTED_SITES: readonly string[] = [];
