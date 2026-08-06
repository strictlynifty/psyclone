//! The frame-timing harness — `09` §4 **P0-17** / **P0-18**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1] (the `FrameRecord` ring) and
//! §B.4.2 (the per-phase marker enum shared by both languages).
//!
//! # What is here
//!
//! [`FrameRing`] — a fixed 600-entry ring, allocated once, never resized — plus a
//! process-wide instance of it and the free functions that write it. The record and the
//! phase enum are **not** defined here: they are wire types in `psyclone-protocol`
//! ([`psyclone_protocol::perf`]) so that `pnpm codegen:types` emits them into
//! `packages/shared-types` and the TypeScript recorder in
//! `packages/core-bindings/src/perf` writes *the same shared record*, which is what
//! §B.4.1 asks for and what a second hand-written copy would quietly stop being.
//!
//! # The three rules this module is built around
//!
//! 1. **No allocation on a frame path.** The ring is one `Vec` allocated at
//!    construction. Writing a phase or a counter is a store into an existing slot.
//!    `crates/psyclone-bench/benches/frame_recorder.rs` measures the per-frame cost;
//!    §B.4.1's claim that the harness is "cheap enough to leave on permanently" is a
//!    measurement, not an assertion.
//! 2. **No clock.** Every timestamp is supplied by the caller in microseconds. ADR-032
//!    rule 8 forbids the core reading a wall clock, and `wasm32-unknown-unknown` has no
//!    `std::time::Instant` to read even if it were allowed. On the wasm target the
//!    embedder passes `performance.now() * 1000`; on native, an `Instant` delta.
//! 3. **Instrumentation never fails.** Every entry point here is infallible and
//!    re-entrancy-safe: [`with_ring`] uses `try_borrow_mut` and *drops* the sample if
//!    the ring is already borrowed. A harness that can panic would make the measurement
//!    the outage, and on wasm a panic is not recoverable at all (ADR-027).
//!
//! # Both languages write the ring, and neither owns it
//!
//! §B.4.1 says the record is "written from both Rust and TypeScript". They do not share
//! memory for it: the TypeScript recorder owns the frame timeline (it is the side with
//! `requestAnimationFrame` and `performance.now()`), the core owns what only the core
//! can see (crossings entering wasm, phases inside a batch), and the core's record for a
//! frame is drained across the boundary in **one** crossing per frame and merged by
//! `frameId`. That respects Spine Rule 3 — a per-phase call into wasm would be exactly
//! the per-object chatter the rule forbids, and would spend the §B.4.5 budget on
//! measuring the §B.4.5 budget.

use std::cell::RefCell;

pub use psyclone_protocol::perf::{
    Backend, BoundaryClass, FRAME_PATH_PHASE_COUNT, FRAME_RING_CAPACITY, FrameRecord, PHASE_COUNT,
    Phase, PhaseSpan, TileCacheSnapshot,
};

pub mod ring;

pub use ring::{FrameRing, FrameTimeStats};

thread_local! {
    /// The process-wide recorder.
    ///
    /// A `thread_local!` because `03` §5.2 gives the core one thread per document
    /// worker and Spine §4 gives each document its own renderer: there is exactly one
    /// writer, and a lock would buy nothing but a stall on the frame path. The
    /// `RefCell` is not for sharing, it is for interior mutability behind
    /// `thread_local!`'s `&`.
    static RECORDER: RefCell<FrameRing> = RefCell::new(FrameRing::new());
}

/// Run `f` against the recorder.
///
/// Returns `None` if the recorder is already borrowed — which happens only if
/// instrumentation is called from inside instrumentation. **The sample is dropped
/// rather than the frame being killed:** rule 3 above. A panic here would be
/// unrecoverable on wasm (ADR-027) and would be caused by the measurement rather than
/// by the thing measured, which is the worst possible provenance for a crash.
pub fn with_ring<R>(f: impl FnOnce(&mut FrameRing) -> R) -> Option<R> {
    RECORDER
        .try_with(|r| r.try_borrow_mut().ok().map(|mut ring| f(&mut ring)))
        .ok()
        .flatten()
}

/// Open a frame. See [`FrameRing::begin_frame`].
pub fn begin_frame(frame_id: u64, begin_ts_us: u64) {
    with_ring(|r| r.begin_frame(frame_id, begin_ts_us));
}

/// Close the frame and return its record. See [`FrameRing::end_frame`].
#[must_use]
pub fn end_frame(present_ts_us: u64) -> Option<FrameRecord> {
    with_ring(|r| r.end_frame(present_ts_us)).flatten()
}

/// Record one occupancy of a phase (`08` §B.4.2).
pub fn phase(phase: Phase, begin_us: u64, end_us: u64) {
    with_ring(|r| r.phase(phase, begin_us, end_us));
}

/// **`08` §B.4.5.** Count one boundary crossing, with its payload size in bytes.
///
/// This is what `psyclone-wasm`'s generated wrappers call. It is deliberately a free
/// function taking no handle: the wrapper is generated code and must not need to thread
/// a recorder through the boundary to do its job.
pub fn count_crossing(class: BoundaryClass, bytes: usize) {
    with_ring(|r| r.count_crossing(class, bytes));
}

/// Mutate the open frame's record. See [`FrameRing::with_current`].
pub fn with_current_frame<R>(f: impl FnOnce(&mut FrameRecord) -> R) -> Option<R> {
    with_ring(|r| r.with_current(f)).flatten()
}

/// The last `n` closed frames, newest first. Diagnostics only — it allocates.
#[must_use]
pub fn recent(n: usize) -> Vec<FrameRecord> {
    with_ring(|r| r.recent(n)).unwrap_or_default()
}

/// p50 / p95 / max over the last `n` closed frames (`08` §B.4.3).
#[must_use]
pub fn frame_time_stats(n: usize) -> FrameTimeStats {
    with_ring(|r| r.frame_time_stats(n)).unwrap_or_default()
}

/// Frames closed since the process started.
#[must_use]
pub fn frames_closed() -> u64 {
    with_ring(|r| r.frames_closed()).unwrap_or(0)
}

/// Clear the recorder. Tests, and `Help > Reset counters`.
pub fn reset() {
    with_ring(FrameRing::reset);
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    /// The free functions and the ring are the same recorder.
    ///
    /// Serialised into one test on purpose: the recorder is a thread-local and Rust's
    /// test harness runs tests on many threads, so two tests touching the global
    /// recorder would either race or — worse — pass for the wrong reason.
    #[test]
    fn the_global_recorder_records() {
        reset();
        begin_frame(7, 1_000);
        count_crossing(BoundaryClass::JsWasm, 32);
        count_crossing(BoundaryClass::JsWasm, 32);
        phase(Phase::Present, 1_500, 1_900);
        with_current_frame(|r| r.dabs = 3);

        let record = end_frame(2_000).unwrap();
        assert_eq!(record.frame_id, 7);
        assert_eq!(record.crossings_js_wasm, 2);
        // Payload bytes are a session total, not a record field — see
        // `FrameRing::crossing_bytes` and OQ-08-14.
        assert_eq!(record.bytes_uploaded, 0);
        assert_eq!(with_ring(|r| r.crossing_bytes()), Some(64));
        assert_eq!(record.dabs, 3);
        assert_eq!(record.duration_us(), 1_000);
        assert_eq!(
            record
                .phases
                .get(Phase::Present.index())
                .map(|s| s.total_us),
            Some(400)
        );

        assert_eq!(frames_closed(), 1);
        assert_eq!(recent(1).len(), 1);
        let stats = frame_time_stats(600);
        assert_eq!(stats.samples, 1);
        assert_eq!(stats.p95_us, 1_000);

        // A re-entrant write drops the sample instead of panicking (rule 3).
        let inner = with_ring(|_| with_ring(|_| 1));
        assert_eq!(inner, Some(None), "re-entrancy must not panic");

        reset();
        assert_eq!(frames_closed(), 0);
    }
}
