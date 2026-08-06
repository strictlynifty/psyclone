//! The structured logging bridge, end to end — `09` §4 **P0-20**.
//!
//! Spec: [`03-Architecture-Overview.md` §14.1], §6.6; **ADR-022**, **ADR-027**.
//!
//! Two properties are asserted here that no unit test inside `log.rs` can reach:
//!
//! 1. **`tracing` really fills the ring**, including ADR-022's "span names match the
//!    phase markers in Part B §4" — a span named `CompositeBuild` becomes a `08` §B.4.2
//!    phase in the frame record as well as a log scope.
//! 2. **The ring drains from inside a panic hook.** This is the property `03` §6.6 item
//!    1 depends on: on `wasm32-unknown-unknown` a panic traps, the instance is dead, and
//!    the hook is the *last* code that runs with memory intact (ADR-027). If the ring
//!    could not be drained there, a wasm panic would be unreportable — which is the
//!    difference between a crash we can fix and a crash we hear about on a forum.
//!
//! These run on the native target, where `catch_unwind` also catches, so the test can
//! observe both the hook's output and its own continued existence. The wasm half — the
//! same ordering through the real trap — is
//! `packages/core-bindings/test/log.test.ts`.

#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::panic;
use std::sync::{Arc, Mutex};

use psyclone_core::log::{self, LogLevel, LogRecord, LogSource};
use psyclone_core::perf::{self, Phase};
use psyclone_protocol::log::LogValue;

#[test]
fn records_reach_the_ring_and_drain_as_json() {
    log::reset();
    log::record(LogLevel::Warn, "tiles.cache", "evicted a tile");
    log::log(
        LogRecord::new(LogLevel::Error, LogSource::Core, "psd.reader", "bad block")
            .with_field("offset", 4096_u32),
    );
    assert_eq!(log::pending(), 2);

    let json = log::drain_json();
    assert_eq!(log::pending(), 0, "a drain empties the ring");

    let parsed: Vec<LogRecord> = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed.len(), 2);
    // Oldest first — 03 §14.1's stream is chronological.
    assert_eq!(parsed[0].scope, "tiles.cache");
    assert_eq!(parsed[1].scope, "psd.reader");
    assert_eq!(parsed[1].level, LogLevel::Error);
    assert!(matches!(
        parsed[1].fields.get("offset"),
        Some(LogValue::Number(_))
    ));
    log::reset();
}

#[test]
fn the_level_filter_is_settable_at_runtime() {
    // ADR-022: "Levels default to `info`; a per-scope override is settable at runtime
    // from the Diagnostics panel without a restart."
    log::reset();
    log::record(LogLevel::Debug, "test", "below the default threshold");
    assert_eq!(log::pending(), 0);

    log::set_min_level(LogLevel::Trace);
    log::record(LogLevel::Debug, "test", "now admitted");
    assert_eq!(log::pending(), 1);
    log::reset();
}

#[test]
fn a_clock_supplied_by_the_embedder_stamps_the_records() {
    log::reset();
    // The core reads no clock of its own (ADR-032 rule 8). Zero until one is installed.
    log::record(LogLevel::Warn, "test", "unstamped");
    assert_eq!(log::drain()[0].t, 0.0);

    log::set_clock(|| 1234.5);
    log::record(LogLevel::Warn, "test", "stamped");
    assert_eq!(log::drain()[0].t, 1234.5);
    log::set_clock(|| 0.0);
    log::reset();
}

#[test]
fn tracing_events_become_log_records() {
    log::reset();
    log::set_min_level(LogLevel::Trace);
    let subscriber = log::RingSubscriber::new();
    tracing::subscriber::with_default(subscriber, || {
        tracing::warn!(target: "tiles.cache", bytes = 4096, spilled = true, "evicting");
    });

    let records = log::drain();
    assert_eq!(records.len(), 1, "got {records:?}");
    let r = &records[0];
    assert_eq!(r.level, LogLevel::Warn);
    assert_eq!(r.src, LogSource::Core);
    assert_eq!(r.scope, "tiles.cache");
    assert_eq!(r.msg, "evicting");
    assert!(matches!(
        r.fields.get("spilled"),
        Some(LogValue::Bool(true))
    ));
    log::reset();
}

/// **ADR-022: "Span names match the phase markers in Part B §4 so a log and a trace are
/// the same vocabulary."** A span named for a `08` §B.4.2 phase becomes a `PhaseSpan` in
/// the current frame record — one instrumentation act, both systems.
#[test]
fn a_span_named_for_a_phase_lands_in_the_frame_record() {
    log::reset();
    perf::reset();
    // A monotonic fake clock: the bridge times spans with the embedder's clock, and the
    // test needs the interval to be deterministic rather than machine-dependent.
    log::set_clock(fake_clock);

    let subscriber = log::RingSubscriber::new();
    perf::begin_frame(1, 0);
    tracing::subscriber::with_default(subscriber, || {
        let span = tracing::info_span!("CompositeBuild");
        let entered = span.enter();
        drop(entered);
        let other = tracing::info_span!("not-a-phase");
        let entered = other.enter();
        drop(entered);
    });
    let record = perf::end_frame(10_000).expect("a frame was open");

    let composite = record.phases[Phase::CompositeBuild.index()];
    assert_eq!(composite.entries, 1, "the span did not become a phase");
    assert!(composite.total_us > 0, "the span had no duration");
    // A span whose name is not a phase is a log scope and nothing more.
    assert!(
        record.phases.iter().filter(|p| p.entries > 0).count() == 1,
        "only the phase-named span may write a span"
    );

    log::set_clock(|| 0.0);
    log::reset();
    perf::reset();
}

/// The clock the span test uses. A plain counter: `03` §14.1 wants a monotonic
/// millisecond clock and a test must not depend on the machine's.
fn fake_clock() -> f64 {
    use std::sync::atomic::{AtomicU64, Ordering};
    static TICK: AtomicU64 = AtomicU64::new(1);
    #[allow(clippy::cast_precision_loss)]
    let t = TICK.fetch_add(1, Ordering::Relaxed) as f64;
    t
}

/// **`03` §6.6 item 1 / ADR-027 — the property the wasm Poison path is built on.**
///
/// > "A panic hook reports the cause **before the trap**, so the payload and location
/// > reach ADR-022's crash record even though the instance does not survive."
///
/// On wasm there is no "after": `panic!` lowers to an `unreachable`, linear memory is
/// indeterminate, and `CoreClient` latches `Poisoned` so no later call may touch the
/// instance — including a later drain. So the drain has to work *here*, from inside the
/// hook, with whatever state the panicking code left behind.
#[test]
fn the_log_ring_drains_from_inside_a_panic_hook() {
    log::reset();
    log::set_min_level(LogLevel::Trace);
    log::record(LogLevel::Info, "tiles.commit", "written before the panic");

    let captured: Arc<Mutex<String>> = Arc::new(Mutex::new(String::new()));
    let sink = Arc::clone(&captured);

    let previous = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        // Exactly what `crates/psyclone-wasm/src/lib.rs`'s hook does, in the same order.
        log::log(
            LogRecord::new(
                LogLevel::Error,
                LogSource::Core,
                "core.panic",
                info.to_string(),
            )
            .with_field("poison", true),
        );
        if let Ok(mut slot) = sink.lock() {
            *slot = log::drain_json();
        }
    }));

    let outcome = panic::catch_unwind(|| {
        panic!("deliberate panic, to prove the hook can still drain");
    });
    panic::set_hook(previous);
    assert!(outcome.is_err(), "the panic must have happened");

    let json = captured.lock().map(|s| s.clone()).unwrap_or_default();
    let records: Vec<LogRecord> = serde_json::from_str(&json).expect("the hook drained JSON");

    // Both the tail of ordinary logging AND the panic record itself crossed.
    assert!(
        records.iter().any(|r| r.scope == "tiles.commit"),
        "the log tail before the panic was lost: {records:?}"
    );
    let panic_record = records
        .iter()
        .find(|r| r.scope == "core.panic")
        .expect("the panic record was not in the batch");
    assert_eq!(panic_record.level, LogLevel::Error);
    assert!(
        panic_record.msg.contains("deliberate panic"),
        "the payload did not reach the record: {}",
        panic_record.msg
    );
    assert!(matches!(
        panic_record.fields.get("poison"),
        Some(LogValue::Bool(true))
    ));

    log::reset();
}

/// A panic raised *while a log-emitting span is open* must still drain.
///
/// This is the shape of the real failure: the panic happens in the middle of
/// instrumented work, not in a quiet moment. It passes because no user code and nothing
/// fallible runs while the ring's `RefCell` is borrowed — the borrow scope is a
/// `VecDeque` push and some integer arithmetic — so a panic cannot be raised while the
/// borrow is held, and the hook's `try_borrow_mut` therefore succeeds.
#[test]
fn a_panic_inside_instrumented_work_still_drains() {
    log::reset();
    log::set_min_level(LogLevel::Trace);

    let captured: Arc<Mutex<usize>> = Arc::new(Mutex::new(0));
    let sink = Arc::clone(&captured);
    let previous = panic::take_hook();
    panic::set_hook(Box::new(move |_| {
        if let Ok(mut n) = sink.lock() {
            *n = log::drain().len();
        }
    }));

    let outcome = panic::catch_unwind(|| {
        let subscriber = log::RingSubscriber::new();
        tracing::subscriber::with_default(subscriber, || {
            let span = tracing::info_span!("CompositeBuild");
            let _entered = span.enter();
            tracing::info!(target: "composite", "half way through");
            panic!("something went wrong mid-phase");
        });
    });
    panic::set_hook(previous);
    assert!(outcome.is_err());

    let drained = captured.lock().map(|n| *n).unwrap_or(0);
    assert!(
        drained >= 1,
        "the hook drained {drained} records; the mid-phase log was lost"
    );
    log::reset();
    perf::reset();
}
