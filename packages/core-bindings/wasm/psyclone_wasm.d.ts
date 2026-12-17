/* tslint:disable */
/* eslint-disable */

/**
 * Emit one record into the core's ring, so a test can prove the drain end to end.
 *
 * Named `__test_` per `10` §8.1's convention, exactly as [`__test_panic`] is: the point
 * of the prefix is that a grep for the shipped surface excludes it.
 */
export function __test_log(level: string, scope: string, msg: string): void;

/**
 * Force a panic, to prove ADR-021 rule 1 end to end.
 *
 * `10` §8.1 requires a test named `panic_poisons_and_recovers`, and it cannot exist
 * without a way to make the core panic on demand. Named `__test_` exactly as `10` §8.1
 * writes it, so the grep in that section finds this.
 */
export function __test_panic(): string;

/**
 * **`03` §6.5 part 1.** The current memory epoch.
 *
 * "Bumped on every `WebAssembly.Memory.grow()`. Any view created at an older epoch is
 * poison." `TileLeaseManager` validates this on every access in debug builds and on
 * every `release()` in release builds.
 */
export function memory_epoch(): number;

/**
 * Artboard ops on the live DocTree — **P6-15**.
 *
 * Coarse JSON batch (Spine Rule 3), not per-layer chatter.
 *
 * Request:
 * ```json
 * { "op": "autoNest"|"setMembership"|"list"|"new"|"delete"|"setBounds"|
 *         "seed"|"clear"|"reparent"|"rename",
 *   "layerId"?: string, "artboardId"?: string | null,
 *   "x"?: number, "y"?: number, "width"?: number, "height"?: number,
 *   "name"?: string, "cx"?: number, "cy"?: number,
 *   "boards"?: SeedBoard[], "membership"?: { [layerId]: artboardId },
 *   "activeId"?: string }
 * ```
 * Response (ok): op-specific object, e.g. `{ "artboardId": "ab-1" }` or board list.
 */
export function psy_artboard_op(request_json: string): string;

/**
 * `08` §B.4.5's session-cumulative boundary-crossing counter for this instance.
 *
 * The returned figure **includes this call**, because reading the counter is itself a
 * crossing and pretending otherwise would make the number wrong in the direction that
 * flatters us.
 */
export function psy_crossings(): number;

/**
 * Open a lease. **`03` §6.5 part 2**: the core cannot grow memory while a lease is
 * outstanding.
 *
 * Returns the epoch the lease was minted at, which is what the view records.
 */
export function psy_lease_open(): number;

/**
 * Release a lease. Idempotent below zero — a double release is a client bug that must
 * not become an underflow panic.
 */
export function psy_lease_release(): void;

/**
 * **`03` §14.1's drain.** Take everything in the core's log ring as a JSON array.
 *
 * Called by `packages/core-bindings/src/log.ts` on ADR-022's 250 ms timer — one
 * crossing per drain regardless of how many records it carries. Oldest first, so the
 * host can merge into a chronological stream without re-sorting.
 */
export function psy_log_drain(): string;

/**
 * How many records are waiting to be drained. HUD affordance.
 */
export function psy_log_pending(): number;

/**
 * Set the core's log threshold (ADR-022: settable at runtime, no restart).
 *
 * Takes one of `trace` / `debug` / `info` / `warn` / `error`.
 *
 * # Errors
 *
 * `UnsupportedFeature` for an unknown level name — a typo in a diagnostics panel is an
 * error value, never a panic (ADR-021).
 */
export function psy_log_set_level(level: string): string;

/**
 * How many leases are open. Exported for the regression test in `10` §8.2 and for the
 * perf HUD.
 */
export function psy_open_lease_count(): number;

/**
 * Resize / (re)create the paint workspace to match the shell document.
 */
export function psy_paint_ensure(width: number, height: number): string;

/**
 * Drain up to `max_frames` of the core's ring, newest first, as JSON.
 *
 * The HUD (`03` §14.2), `Help > Export Performance Trace` and ADR-022's diagnostic
 * bundle. **Not** a per-frame call: the ring is 600 frames and this allocates.
 */
export function psy_perf_drain(max_frames: number): string;

/**
 * **One crossing per frame.** Close the core's open frame and open the next.
 *
 * `08` §B.4.1 has both languages writing the same record; this is the seam. The
 * TypeScript recorder owns the frame timeline — it is the side with
 * `requestAnimationFrame` and `performance.now()` — and calls this once at the top of
 * each frame to (a) close the frame that just ended and get the core's counters for it,
 * and (b) open the new one so that crossings and phases recorded inside wasm during
 * this frame land in the right slot.
 *
 * **One call, not two, and not one per phase.** Spine Rule 3: a per-phase call into
 * wasm would be exactly the chatter the rule forbids, and would spend `08` §B.4.5's
 * 32-crossing budget on measuring the 32-crossing budget.
 *
 * Returns the closed [`FrameRecord`](psyclone_protocol::FrameRecord) as JSON, or a
 * `null` value on the first call of a session, when there is nothing to close.
 */
export function psy_perf_frame(frame_id: number, begin_us: number, present_us: number): string;

/**
 * Reset the core's frame ring. Tests, and `Help > Reset counters`.
 */
export function psy_perf_reset(): void;

/**
 * Play a recorded Action JSON against the live DocTree + optional paint host — **P6-02**.
 *
 * Request: Action serialised as `{ "name", "steps": [{ "commandId", "params", "enabled", "modal" }] }`.
 * Pixel-backed steps (`applyFilter`, `paintStroke`, `galleryFilter`, `liquifyCommit`) run on
 * the paint workspace when present; structural steps always mutate DOC.
 */
export function psy_play_action(action_json: string): string;

/**
 * `03` §6.7 — the version this build speaks, as `{"major":n,"minor":n}`.
 */
export function psy_protocol_version(): string;

/**
 * Answer a [`Query`] (`03` §6.1: queries are separate, asynchronous and never mutate).
 *
 * Takes and returns JSON. `03` §6.1's rule that the boundary is coarse means the cost
 * of a string encode per *batch* is irrelevant; it is per-*object* chatter that is
 * forbidden. When profiling says otherwise, the replacement is a binary codec behind
 * this same signature — not a finer-grained API.
 */
export function psy_query(request_json: string): string;

/**
 * Font fallback itemize — **P3-16** / `06` §4.12.
 *
 * Request: `{ "text": string, "requestedFamily"?: string }`.
 * Response: `FallbackResolve` JSON (original family preserved; runs with substitutions).
 */
export function psy_resolve_fallback(request_json: string): string;

/**
 * Write a recognisable pattern into the scratch arena so a test can tell a live view
 * from a detached one. Deterministic — CLAUDE.md §10 forbids `Math.random()`-style
 * non-reproducibility anywhere a result must be reproducible.
 */
export function psy_scratch_fill(seed: number): void;

/**
 * Grow the scratch arena to at least `bytes`, bumping the epoch if the backing
 * allocation moved.
 *
 * **This is the one place that grows the heap** (`03` §6.5 part 1), and it is the one
 * place that increments [`memory_epoch`].
 *
 * # Errors
 *
 * `BudgetExceeded` with `would_grow: 1` in the context while any lease is open —
 * `03` §6.5 part 2's `WouldGrow`. The caller drains its leases and retries at the next
 * safepoint. ADR-021: this is an expected error value, never a panic.
 */
export function psy_scratch_reserve(bytes: number): string;

/**
 * Shape text with optional OpenType face bytes — **P3-15**.
 *
 * Request JSON: `{ "text": string, "fontSize": number, "fontB64"?: string, "faceIndex"?: number }`.
 * When `fontB64` is missing or invalid, returns stub half-em advances (same as core
 * without a face). Response is a wire `Result` of a serialised [`GlyphRun`].
 *
 * Coarse batch: one font blob + whole string, not per-glyph chatter (Spine Rule 3).
 */
export function psy_shape_text(request_json: string): string;

/**
 * Apply a [`CommandBatch`] (`03` §6.3). All of it or none of it.
 */
export function psy_submit(batch_json: string): string;

/**
 * The banner `09` §4's demo script points at: `core 0.1.0 (wasm32-unknown-unknown)`.
 *
 * Returned as a bare string rather than a `WireResult` because it cannot fail and
 * because the loader needs something to show before the protocol handshake completes.
 */
export function psy_version_banner(): string;

/**
 * Length of the scratch arena in bytes.
 */
export function scratch_len(): number;

/**
 * Byte offset of the scratch arena within the linear memory.
 */
export function scratch_ptr(): number;

/**
 * Called once by the loader. Installs the clock, the `tracing` bridge and the panic
 * hook that routes a panic into the structured log rather than an opaque `unreachable`.
 */
export function start(): void;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __test_log: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __test_panic: () => [number, number];
    readonly psy_artboard_op: (a: number, b: number) => [number, number];
    readonly psy_log_drain: () => [number, number];
    readonly psy_log_set_level: (a: number, b: number) => [number, number];
    readonly psy_paint_ensure: (a: number, b: number) => [number, number];
    readonly psy_perf_drain: (a: number) => [number, number];
    readonly psy_perf_frame: (a: number, b: number, c: number) => [number, number];
    readonly psy_play_action: (a: number, b: number) => [number, number];
    readonly psy_protocol_version: () => [number, number];
    readonly psy_query: (a: number, b: number) => [number, number];
    readonly psy_resolve_fallback: (a: number, b: number) => [number, number];
    readonly psy_scratch_fill: (a: number) => void;
    readonly psy_scratch_reserve: (a: number) => [number, number];
    readonly psy_shape_text: (a: number, b: number) => [number, number];
    readonly psy_submit: (a: number, b: number) => [number, number];
    readonly psy_version_banner: () => [number, number];
    readonly scratch_len: () => number;
    readonly psy_log_pending: () => number;
    readonly psy_perf_reset: () => void;
    readonly start: () => void;
    readonly scratch_ptr: () => number;
    readonly psy_lease_release: () => void;
    readonly memory_epoch: () => number;
    readonly psy_crossings: () => number;
    readonly psy_open_lease_count: () => number;
    readonly psy_lease_open: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
