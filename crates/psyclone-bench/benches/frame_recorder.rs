//! **What the frame-timing harness actually costs** — `09` §4 **P0-17**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1]:
//!
//! > "In release builds the counters are plain integer increments — **cheap enough to
//! > leave on permanently**, which is the point: the harness is not a debug build
//! > feature, because the frames that matter happen on users' machines."
//!
//! That is a claim about cost, and `08` §B.6's governing rule cuts both ways: "no
//! optimization on this page may be applied before the measurement that justifies it"
//! implies no *cost* claim survives without one either. This bench is the measurement.
//!
//! The number that matters is the per-frame overhead against `08` B.1's **P3 frame-time
//! budget of 16.7 ms** (8.3 ms stretch at 120 Hz). Anything under ~1 µs per frame is
//! under 0.01% of the budget, which is what "leave it on permanently" has to mean.
//!
//! Run: `cargo bench -p psyclone-bench --bench frame_recorder`.

use criterion::{Criterion, criterion_group, criterion_main};
use psyclone_core::log;
use psyclone_core::perf::{self, BoundaryClass, FrameRing, Phase};
use std::hint::black_box;

/// A realistic frame on the interaction path: `08` §B.4.2's ten on-path phases and
/// `08` §B.4.5's full 32-crossing JS↔WASM budget, plus the counters a brush frame moves.
fn instrument_one_frame(ring: &mut FrameRing, id: u64) {
    let base = id * 8_333; // 120 Hz, in µs
    ring.begin_frame(id, base);
    let mut t = base;
    for phase in Phase::ALL.into_iter().take(10) {
        ring.phase(phase, t, t + 400);
        t += 400;
    }
    for _ in 0..32 {
        ring.count_crossing(BoundaryClass::JsWasm, 512);
    }
    ring.with_current(|r| {
        r.dabs = 24;
        r.tiles_dirtied = 12;
        r.draw_calls = 6;
        r.input_events = 4;
        r.coalesced_samples = 18;
    });
    black_box(ring.end_frame(base + 8_000));
}

fn bench_ring(c: &mut Criterion) {
    let mut group = c.benchmark_group("perf/frame-recorder");

    // The floor: an empty open/close pair. This is what a frame costs when nothing
    // happened, which is the case a HUD-off release build is charged for.
    group.bench_function("empty-frame", |b| {
        let mut ring = FrameRing::new();
        let mut id = 0u64;
        b.iter(|| {
            ring.begin_frame(black_box(id), black_box(id * 8_333));
            black_box(ring.end_frame(black_box(id * 8_333 + 8_000)));
            id += 1;
        });
    });

    // The realistic case — this is the number to quote against P3's 16.7 ms.
    group.bench_function("full-frame-10-phases-32-crossings", |b| {
        let mut ring = FrameRing::new();
        let mut id = 0u64;
        b.iter(|| {
            instrument_one_frame(&mut ring, black_box(id));
            id += 1;
        });
    });

    // The single most frequent operation: `08` §B.4.5's counter increment, which every
    // generated binding wrapper performs (P0-19).
    group.bench_function("count-crossing", |b| {
        let mut ring = FrameRing::new();
        ring.begin_frame(0, 0);
        b.iter(|| ring.count_crossing(black_box(BoundaryClass::JsWasm), black_box(128)));
    });

    // One phase span, the other per-frame primitive.
    group.bench_function("phase-span", |b| {
        let mut ring = FrameRing::new();
        ring.begin_frame(0, 0);
        b.iter(|| {
            ring.phase(
                black_box(Phase::CompositeBuild),
                black_box(10),
                black_box(410),
            )
        });
    });

    // Through the thread-local free functions — what `psyclone-wasm`'s wrappers and any
    // core-internal caller actually reach. The delta against `count-crossing` is the
    // price of the `thread_local!` + `RefCell` indirection, which is the one design
    // choice here that could plausibly be too expensive.
    group.bench_function("count-crossing-via-thread-local", |b| {
        perf::begin_frame(0, 0);
        b.iter(|| perf::count_crossing(black_box(BoundaryClass::JsWasm), black_box(128)));
    });

    // 08 §B.4.3's HUD read: p50/p95/max over the full 600-frame window, once per HUD
    // repaint. Not a frame-path cost unless the HUD is open, but it is the reason the
    // ring is 600 entries rather than 60.
    group.bench_function("stats-over-600-frames", |b| {
        let mut ring = FrameRing::new();
        for i in 0..600u64 {
            instrument_one_frame(&mut ring, i);
        }
        b.iter(|| black_box(ring.frame_time_stats(black_box(600))));
    });

    group.finish();
}

/// ADR-022's ring: what one structured record costs when the level admits it, and what
/// it costs when it does not. The second number is the one that matters, because a
/// `trace!` in a tile loop is only acceptable if a filtered-out record is nearly free.
fn bench_log(c: &mut Criterion) {
    let mut group = c.benchmark_group("perf/log-ring");

    group.bench_function("record-at-info", |b| {
        log::reset();
        log::set_min_level(log::LogLevel::Trace);
        b.iter(|| {
            log::record(
                log::LogLevel::Info,
                "bench.log",
                black_box("a bounded message"),
            )
        });
    });

    group.bench_function("record-filtered-out", |b| {
        log::reset();
        log::set_min_level(log::LogLevel::Warn);
        b.iter(|| log::record(log::LogLevel::Debug, "bench.log", black_box("never stored")));
    });

    group.finish();
    log::reset();
}

criterion_group!(benches, bench_ring, bench_log);
criterion_main!(benches);
