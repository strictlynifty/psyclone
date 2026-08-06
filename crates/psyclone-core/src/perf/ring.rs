//! The 600-frame ring itself — `09` §4 **P0-17**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1].
//!
//! > "A fixed-size ring buffer of the last **600 frames** (5 s at 120 Hz), **allocated
//! > once, never resized**, written from both Rust and TypeScript into the same shared
//! > record … In release builds the counters are plain integer increments — cheap enough
//! > to leave on permanently, which is the point: **the harness is not a debug build
//! > feature**, because the frames that matter happen on users' machines."
//!
//! Everything in this file exists to keep that last sentence true. There is no
//! allocation after construction, no formatting, no locking and no clock read on any
//! path a frame takes; `crates/psyclone-bench/benches/frame_recorder.rs` measures what
//! the claim is worth rather than asserting it.

use psyclone_protocol::perf::{
    Backend, BoundaryClass, FRAME_RING_CAPACITY, FrameRecord, Phase, PhaseSpan, TileCacheSnapshot,
};

/// A fixed ring of [`FrameRecord`]s.
///
/// One writer per thread. `03` §5.2 puts the core in a document worker and Spine §4
/// keeps one document per renderer, so "the recorder is single-writer" is a property of
/// the architecture rather than a hope; the module-level thread-local in
/// [`crate::perf`] is what enforces it in code.
#[derive(Debug)]
pub struct FrameRing {
    /// Allocated once at [`FrameRing::new`] and never resized. Not an array on the
    /// stack: 600 records is ~200 KiB and a stack temporary that size is a hazard on
    /// the wasm target, whose default stack is 1 MiB.
    slots: Vec<FrameRecord>,
    /// Index of the slot currently being written.
    write: usize,
    /// Frames closed since construction. Also the next implicit frame id.
    closed: u64,
    /// Whether [`FrameRing::begin_frame`] has been called without a matching
    /// [`FrameRing::end_frame`].
    open: bool,
    /// Session-cumulative payload bytes across all boundary crossings.
    ///
    /// `08` §B.4.5 asks for "a byte count where a payload is passed", and §B.4.1's
    /// `FrameRecord` has **no field to put it in** — its byte fields are `bytes_uploaded`
    /// / `bytes_downloaded` / `bytes_scratch_io`, which are cost centre 2's GPU and
    /// scratch traffic, not boundary payloads. Folding crossing bytes into
    /// `bytes_uploaded` would corrupt the one number `08` §B.3 cost centre 2 is measured
    /// by, so they are kept here instead and reported per session. Registered as
    /// **OQ-08-14**.
    crossing_bytes: u64,
}

impl Default for FrameRing {
    fn default() -> Self {
        Self::new()
    }
}

impl FrameRing {
    /// `08` §B.4.1's 600 frames — 5 s at 120 Hz.
    pub const CAPACITY: usize = FRAME_RING_CAPACITY;

    /// Allocate the ring. **The only allocation this type ever performs.**
    #[must_use]
    pub fn new() -> Self {
        Self {
            slots: vec![FrameRecord::EMPTY; Self::CAPACITY],
            write: 0,
            closed: 0,
            open: false,
            crossing_bytes: 0,
        }
    }

    /// Open a frame, resetting the slot it will be written into.
    ///
    /// `begin_ts_us` is microseconds on *the caller's* monotonic clock — the core reads
    /// no clock of its own (ADR-032 rule 8; and `wasm32-unknown-unknown` has no
    /// `Instant`). On the wasm target that is `performance.now() * 1000`.
    ///
    /// Calling it while a frame is open closes the previous one implicitly with a zero
    /// present time. That is a caller bug, and dropping the frame would hide it; a
    /// record with `present_ts_us == 0` is visibly wrong in the HUD, which is what a
    /// caller bug should look like.
    pub fn begin_frame(&mut self, frame_id: u64, begin_ts_us: u64) {
        if self.open {
            self.advance();
        }
        if let Some(slot) = self.slots.get_mut(self.write) {
            *slot = FrameRecord::EMPTY;
            slot.frame_id = frame_id;
            slot.begin_ts_us = begin_ts_us;
        }
        self.open = true;
    }

    /// Record one occupancy of a phase (`08` §B.4.2).
    ///
    /// Times are absolute microseconds on the same clock as `begin_frame`; the span
    /// stores them relative to the frame's begin, which is what makes them `u32`.
    /// Re-entering a phase within a frame accumulates: `total_us` sums, `entries`
    /// counts, `begin_us` keeps the first entry.
    pub fn phase(&mut self, phase: Phase, begin_us: u64, end_us: u64) {
        self.ensure_open();
        let base = self.slots.get(self.write).map_or(0, |s| s.begin_ts_us);
        let Some(slot) = self.slots.get_mut(self.write) else {
            return;
        };
        let Some(span) = slot.phases.get_mut(phase.index()) else {
            return;
        };
        let rel_begin = u32::try_from(begin_us.saturating_sub(base)).unwrap_or(u32::MAX);
        let dur = u32::try_from(end_us.saturating_sub(begin_us)).unwrap_or(u32::MAX);
        if span.entries == 0 {
            span.begin_us = rel_begin;
        }
        *span = PhaseSpan {
            begin_us: span.begin_us,
            total_us: span.total_us.saturating_add(dur),
            entries: span.entries.saturating_add(1),
        };
    }

    /// **`08` §B.4.5.** Count one boundary crossing and its payload bytes.
    ///
    /// Saturating rather than wrapping: a `u16` counter that wraps would report 3
    /// crossings for 65 539 and turn a catastrophic regression into a passing budget.
    ///
    /// The byte count goes to the session total ([`FrameRing::crossing_bytes`]), not into
    /// the record — see that field for why.
    pub fn count_crossing(&mut self, class: BoundaryClass, bytes: usize) {
        self.ensure_open();
        self.crossing_bytes = self
            .crossing_bytes
            .saturating_add(u64::try_from(bytes).unwrap_or(u64::MAX));
        let Some(slot) = self.slots.get_mut(self.write) else {
            return;
        };
        match class {
            BoundaryClass::JsWasm => {
                slot.crossings_js_wasm = slot.crossings_js_wasm.saturating_add(1);
            }
            BoundaryClass::WorkerMessage => {
                slot.crossings_worker = slot.crossings_worker.saturating_add(1);
            }
            BoundaryClass::MainIpc => slot.crossings_ipc = slot.crossings_ipc.saturating_add(1),
        }
    }

    /// Session-cumulative boundary payload bytes (`08` §B.4.5).
    #[must_use]
    pub const fn crossing_bytes(&self) -> u64 {
        self.crossing_bytes
    }

    /// Mutate the open frame's record directly.
    ///
    /// The escape hatch for the counters that have no dedicated method — `dabs`,
    /// `tiles_dirtied`, `draw_calls`, the GPU fields. A closure rather than
    /// `&mut FrameRecord` so the borrow cannot outlive the call and be written to after
    /// the frame has been closed and reused.
    pub fn with_current<R>(&mut self, f: impl FnOnce(&mut FrameRecord) -> R) -> Option<R> {
        self.ensure_open();
        self.slots.get_mut(self.write).map(f)
    }

    /// Close the frame and return the completed record.
    ///
    /// Returns `None` when no frame was open — closing twice is a caller bug that must
    /// not fabricate a record, because a fabricated frame is worse than a missing one in
    /// a p95 (`08` B.1 measures p95 precisely because the worst frames are the product).
    pub fn end_frame(&mut self, present_ts_us: u64) -> Option<FrameRecord> {
        if !self.open {
            return None;
        }
        let record = {
            let slot = self.slots.get_mut(self.write)?;
            slot.present_ts_us = present_ts_us;
            *slot
        };
        self.advance();
        Some(record)
    }

    /// Set the tile-cache snapshot for the open frame (`08` §B.4.3).
    pub fn set_cache(&mut self, cache: TileCacheSnapshot) {
        self.with_current(|r| r.cache = cache);
    }

    /// Set the backend and mip level for the open frame.
    pub fn set_backend(&mut self, backend: Backend, mip_level: u8) {
        self.with_current(|r| {
            r.backend = backend;
            r.mip_level = mip_level;
        });
    }

    /// Whether a frame is open.
    #[must_use]
    pub const fn is_open(&self) -> bool {
        self.open
    }

    /// Frames closed since construction — **not** capped at the capacity.
    #[must_use]
    pub const fn frames_closed(&self) -> u64 {
        self.closed
    }

    /// How many closed frames the ring currently holds.
    #[must_use]
    pub fn len(&self) -> usize {
        usize::try_from(self.closed)
            .unwrap_or(usize::MAX)
            .min(Self::CAPACITY)
    }

    /// Whether the ring holds no closed frames.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.len() == 0
    }

    /// A read-only view of the frame being written, if any.
    #[must_use]
    pub fn current(&self) -> Option<&FrameRecord> {
        if self.open {
            self.slots.get(self.write)
        } else {
            None
        }
    }

    /// Visit the last `n` closed frames, **newest first**, without allocating.
    ///
    /// This is what the HUD and the trace exporter use. `n` is clamped to what the ring
    /// holds, so `for_each_recent(FrameRing::CAPACITY, …)` always means "everything".
    pub fn for_each_recent(&self, n: usize, mut f: impl FnMut(&FrameRecord)) {
        let have = self.len();
        for i in 0..n.min(have) {
            // `write` is the open/next slot, so the newest closed frame is write-1.
            let idx = (self.write + Self::CAPACITY - 1 - i) % Self::CAPACITY;
            if let Some(r) = self.slots.get(idx) {
                f(r);
            }
        }
    }

    /// The last `n` closed frames, newest first.
    ///
    /// Allocates — **diagnostics only**. `08` §B.4.1 puts the ring on the hot path and
    /// the *dump* on `Help > Export Performance Trace`, which is not one.
    #[must_use]
    pub fn recent(&self, n: usize) -> Vec<FrameRecord> {
        let mut out = Vec::with_capacity(n.min(self.len()));
        self.for_each_recent(n, |r| out.push(*r));
        out
    }

    /// Summary statistics over the last `n` closed frames, in microseconds.
    ///
    /// `08` §B.4.3's Frame section: "p50 / p95 / max frame time over the last 600
    /// frames". p95 rather than the mean because "an editor is judged on its worst
    /// frames" (`08` B.1).
    #[must_use]
    pub fn frame_time_stats(&self, n: usize) -> FrameTimeStats {
        let mut durations: Vec<u64> = Vec::with_capacity(n.min(self.len()));
        self.for_each_recent(n, |r| durations.push(r.duration_us()));
        FrameTimeStats::from_samples(&mut durations)
    }

    /// Clear every counter and every slot. Tests and `Help > Reset counters` only.
    pub fn reset(&mut self) {
        for slot in &mut self.slots {
            *slot = FrameRecord::EMPTY;
        }
        self.write = 0;
        self.closed = 0;
        self.open = false;
        self.crossing_bytes = 0;
    }

    /// The capacity in bytes, for the memory report in `08` §B.2.
    #[must_use]
    pub fn heap_bytes(&self) -> usize {
        self.slots.capacity() * core::mem::size_of::<FrameRecord>()
    }

    /// Open an implicit frame so that a crossing counted between frames is not lost.
    ///
    /// `08` §B.4.5 counts crossings per frame, and a call that happens outside any frame
    /// — during load, during a `postMessage` reply after present — still crossed the
    /// boundary. Attributing it to an implicit frame keeps the session total honest.
    fn ensure_open(&mut self) {
        if !self.open {
            self.begin_frame(self.closed, 0);
        }
    }

    fn advance(&mut self) {
        self.write = (self.write + 1) % Self::CAPACITY;
        self.closed = self.closed.saturating_add(1);
        self.open = false;
    }
}

/// p50 / p95 / max over a set of frame durations, in microseconds.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct FrameTimeStats {
    /// Median.
    pub p50_us: u64,
    /// 95th percentile — the number `08` B.1's budgets gate on.
    pub p95_us: u64,
    /// Worst frame in the window.
    pub max_us: u64,
    /// How many frames the statistics were computed over.
    pub samples: usize,
}

impl FrameTimeStats {
    /// Sorts `samples` in place and summarises. Empty input gives an all-zero summary
    /// rather than an error: "no frames yet" is a state, not a failure.
    #[must_use]
    pub fn from_samples(samples: &mut [u64]) -> Self {
        if samples.is_empty() {
            return Self::default();
        }
        samples.sort_unstable();
        let n = samples.len();
        let at = |q: f64| -> u64 {
            #[allow(
                clippy::cast_possible_truncation,
                clippy::cast_sign_loss,
                clippy::cast_precision_loss
            )]
            let rank = ((q * (n as f64 - 1.0)).round() as usize).min(n - 1);
            samples.get(rank).copied().unwrap_or(0)
        };
        Self {
            p50_us: at(0.50),
            p95_us: at(0.95),
            max_us: samples.last().copied().unwrap_or(0),
            samples: n,
        }
    }
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use super::*;

    fn frame(ring: &mut FrameRing, id: u64, begin: u64, present: u64) {
        ring.begin_frame(id, begin);
        ring.end_frame(present);
    }

    #[test]
    fn the_ring_is_exactly_600_frames() {
        // 08 §B.4.1: "the last 600 frames (5 s at 120 Hz)".
        assert_eq!(FrameRing::CAPACITY, 600);
    }

    #[test]
    fn the_ring_never_resizes() {
        let mut ring = FrameRing::new();
        let capacity_at_start = ring.heap_bytes();
        for i in 0..(FrameRing::CAPACITY as u64 * 3) {
            frame(&mut ring, i, i * 1000, i * 1000 + 500);
        }
        assert_eq!(ring.heap_bytes(), capacity_at_start, "the ring reallocated");
        assert_eq!(ring.len(), FrameRing::CAPACITY);
        assert_eq!(ring.frames_closed(), 1800);
    }

    /// **The allocation-free claim, proved structurally rather than by timing.**
    ///
    /// `08` §B.4.1: "allocated once, never resized". A `Vec` that never reallocates
    /// keeps the same backing pointer *and* the same capacity, so comparing both across
    /// three full wraps of the ring proves no allocation happened on any frame path.
    /// The cost of that path is measured separately by
    /// `crates/psyclone-bench/benches/frame_recorder.rs`.
    #[test]
    fn the_ring_never_reallocates() {
        let mut ring = FrameRing::new();
        let ptr_at_start = ring.slots.as_ptr() as usize;
        let capacity_at_start = ring.slots.capacity();

        for i in 0..(FrameRing::CAPACITY as u64 * 3) {
            ring.begin_frame(i, i * 1000);
            for p in Phase::ALL {
                ring.phase(p, i * 1000 + 10, i * 1000 + 20);
            }
            for _ in 0..32 {
                ring.count_crossing(BoundaryClass::JsWasm, 512);
            }
            ring.with_current(|r| r.dabs += 1);
            ring.end_frame(i * 1000 + 500);
        }

        assert_eq!(ring.slots.as_ptr() as usize, ptr_at_start, "the ring moved");
        assert_eq!(ring.slots.capacity(), capacity_at_start, "the ring grew");
    }

    #[test]
    fn it_keeps_the_newest_frames_and_drops_the_oldest() {
        let mut ring = FrameRing::new();
        for i in 0..(FrameRing::CAPACITY as u64 + 10) {
            frame(&mut ring, i, i * 1000, i * 1000 + 100);
        }
        let recent = ring.recent(3);
        assert_eq!(recent.len(), 3);
        // Newest first.
        assert_eq!(recent[0].frame_id, FrameRing::CAPACITY as u64 + 9);
        assert_eq!(recent[1].frame_id, FrameRing::CAPACITY as u64 + 8);
        // The very first frames are gone.
        let all = ring.recent(FrameRing::CAPACITY);
        assert!(all.iter().all(|r| r.frame_id >= 10));
    }

    #[test]
    fn phases_accumulate_across_re_entry() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 10_000);
        ring.phase(Phase::CompositeBuild, 10_100, 10_400); // 300 µs
        ring.phase(Phase::CompositeBuild, 10_600, 10_700); // 100 µs
        let r = ring.end_frame(11_000).unwrap();
        let span = r.phases[Phase::CompositeBuild.index()];
        assert_eq!(span.entries, 2);
        assert_eq!(span.total_us, 400);
        assert_eq!(span.begin_us, 100, "begin is the FIRST entry, relative");
        assert_eq!(r.duration_us(), 1000);
    }

    #[test]
    fn every_phase_has_its_own_slot() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 0);
        for (i, p) in Phase::ALL.into_iter().enumerate() {
            ring.phase(p, i as u64, i as u64 + 1);
        }
        let r = ring.end_frame(100).unwrap();
        for p in Phase::ALL {
            assert_eq!(r.phases[p.index()].entries, 1, "{p:?}");
            assert_eq!(r.phases[p.index()].total_us, 1, "{p:?}");
        }
    }

    #[test]
    fn crossings_are_counted_per_class_and_survive_saturation() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 0);
        for _ in 0..5 {
            ring.count_crossing(BoundaryClass::JsWasm, 16);
        }
        ring.count_crossing(BoundaryClass::WorkerMessage, 0);
        let r = ring.end_frame(1).unwrap();
        assert_eq!(r.crossings_js_wasm, 5);
        assert_eq!(r.crossings_worker, 1);
        assert_eq!(r.crossings_ipc, 0);
        assert_eq!(
            r.bytes_uploaded, 0,
            "crossing payload bytes must NOT be folded into cost centre 2's counter"
        );

        // 08 §B.4.5's budget is 32; five is inside it.
        assert!(!r.exceeds_crossing_budget());
        assert_eq!(
            ring.crossing_bytes(),
            80,
            "payload bytes are a session total"
        );
    }

    #[test]
    fn a_crossing_outside_a_frame_is_not_lost() {
        let mut ring = FrameRing::new();
        ring.count_crossing(BoundaryClass::JsWasm, 4);
        assert!(ring.is_open(), "an implicit frame must have opened");
        let r = ring.end_frame(1).unwrap();
        assert_eq!(r.crossings_js_wasm, 1);
    }

    #[test]
    fn closing_twice_returns_none_rather_than_a_fabricated_frame() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 0);
        assert!(ring.end_frame(10).is_some());
        assert!(ring.end_frame(20).is_none());
        assert_eq!(ring.frames_closed(), 1);
    }

    #[test]
    fn stats_report_p50_p95_and_max() {
        let mut ring = FrameRing::new();
        for i in 0..100u64 {
            // 8 ms frames with one 40 ms stall.
            let dur = if i == 50 { 40_000 } else { 8_000 };
            frame(&mut ring, i, i * 100_000, i * 100_000 + dur);
        }
        let s = ring.frame_time_stats(FrameRing::CAPACITY);
        assert_eq!(s.samples, 100);
        assert_eq!(s.p50_us, 8_000);
        assert_eq!(s.max_us, 40_000, "the stall must survive into max");
        assert_eq!(s.p95_us, 8_000, "one stall in 100 does not move p95");
    }

    #[test]
    fn empty_stats_are_zero_not_an_error() {
        let ring = FrameRing::new();
        assert_eq!(ring.frame_time_stats(10), FrameTimeStats::default());
        assert!(ring.is_empty());
    }

    #[test]
    fn with_current_reaches_the_counters_that_have_no_method() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 0);
        ring.with_current(|r| {
            r.dabs = 42;
            r.draw_calls = 7;
            r.gpu_ns = 123;
            r.gpu_ns_valid = true;
        });
        ring.set_backend(Backend::WebGpu, 2);
        let r = ring.end_frame(1).unwrap();
        assert_eq!(r.dabs, 42);
        assert_eq!(r.draw_calls, 7);
        assert_eq!(r.backend, Backend::WebGpu);
        assert_eq!(r.mip_level, 2);
        assert!(r.gpu_ns_valid);
    }

    /// A frame opened while another is open closes the first rather than losing it.
    #[test]
    fn an_unclosed_frame_is_kept_with_a_visibly_wrong_present_time() {
        let mut ring = FrameRing::new();
        ring.begin_frame(1, 100);
        ring.begin_frame(2, 200);
        let r = ring.end_frame(300).unwrap();
        assert_eq!(r.frame_id, 2);
        let all = ring.recent(2);
        assert_eq!(all.len(), 2);
        assert_eq!(all[1].frame_id, 1);
        assert_eq!(
            all[1].present_ts_us, 0,
            "an abandoned frame is visibly wrong"
        );
    }
}
