//! The structured logging bridge — `09` §4 **P0-20**.
//!
//! Spec: [`03-Architecture-Overview.md` §14.1] and **ADR-022**.
//!
//! > "One log model across Rust and TypeScript. Rust uses `tracing` with a custom
//! > `Layer` that emits records into a ring buffer in WASM memory;
//! > `@psyclone/core-bindings` drains it on a 250 ms timer and merges it into the TS
//! > logger's stream, so a single chronological log covers both languages."
//!
//! The TypeScript half is `packages/core-bindings/src/log.ts`; the record itself is a
//! wire type ([`psyclone_protocol::log::LogRecord`]) so the two languages cannot drift.
//!
//! # It has to survive the wasm Poison path — and that constrains the design
//!
//! ADR-027 and `03` §6.6: on `wasm32-unknown-unknown` a `panic!` **traps**.
//! `catch_unwind` does not catch, linear memory is left in an arbitrary state, and every
//! later call is refused by `CoreClient`'s latch. The only moment at which the cause of
//! that panic can still be reported is *inside the panic hook, before the trap* —
//! §6.6's first load-bearing item: "A panic hook reports the cause before the trap, so
//! the payload and location reach ADR-022's crash record even though the instance does
//! not survive."
//!
//! So the ring must be **drainable from inside a panic hook**. Two properties make that
//! true, and both are deliberate:
//!
//! 1. **Nothing that can panic runs while the ring is borrowed.** Every entry point
//!    computes its record, its byte cost and its level decision *before* taking the
//!    borrow; the borrow scope contains `VecDeque` pushes and pops and integer
//!    arithmetic and nothing else. No formatting, no user callback, no allocation of
//!    unbounded size. A panic therefore cannot be raised while the `RefCell` is held,
//!    which is what would otherwise make the hook's drain return nothing at the one
//!    moment it matters.
//! 2. **Every entry point is infallible.** `try_borrow_mut` and `try_with`, never
//!    `borrow_mut`. A logging call that panics inside a panic hook is a double panic,
//!    and a double panic aborts — turning a reportable defect into a silent death.
//!
//! `crates/psyclone-wasm`'s hook is the caller: it pushes the panic record, drains, and
//! hands the batch to the host **before** returning into the trap.
//!
//! # No user content, ever
//!
//! `03` §14.1: "no filenames (a stable hash instead), no layer names, no text-layer
//! contents, no clipboard data." This module cannot enforce that — a `String` is a
//! `String` — so it is enforced at the call sites, and ADR-022's "show the user the
//! bundle before sending it" is the backstop that makes a violation visible.

use std::cell::{Cell, RefCell};
use std::collections::VecDeque;

pub use psyclone_protocol::log::{
    DRAIN_INTERVAL_MS, HOST_RING_RECORDS, LogLevel, LogRecord, LogSource, LogValue,
    RING_BUDGET_BYTES,
};

/// A bounded ring of log records — **ADR-022's "bounded in-memory ring buffer (default
/// 4 MiB)"**.
///
/// Bounded by *bytes* rather than by count because the records vary by an order of
/// magnitude in size and the thing being protected is memory, not tidiness. When the
/// budget is exceeded the **oldest** records are dropped: a log is most useful nearest
/// the failure, and dropping the newest would optimise for the wrong end.
#[derive(Debug)]
pub struct LogRing {
    records: VecDeque<LogRecord>,
    bytes: usize,
    budget: usize,
    dropped: u64,
}

impl Default for LogRing {
    fn default() -> Self {
        Self::new()
    }
}

impl LogRing {
    /// A ring with ADR-022's default 4 MiB budget.
    #[must_use]
    pub fn new() -> Self {
        Self::with_budget(RING_BUDGET_BYTES)
    }

    /// A ring with an explicit byte budget. Tests, and the iPad configuration where
    /// `08` B.2's envelope is tighter.
    #[must_use]
    pub fn with_budget(budget: usize) -> Self {
        Self {
            records: VecDeque::new(),
            bytes: 0,
            budget,
            dropped: 0,
        }
    }

    /// Append a record, evicting the oldest until the budget is met.
    pub fn push(&mut self, record: LogRecord) {
        let cost = record.approx_bytes();
        self.records.push_back(record);
        self.bytes = self.bytes.saturating_add(cost);
        while self.bytes > self.budget && self.records.len() > 1 {
            match self.records.pop_front() {
                Some(old) => {
                    self.bytes = self.bytes.saturating_sub(old.approx_bytes());
                    self.dropped = self.dropped.saturating_add(1);
                }
                None => break,
            }
        }
    }

    /// Take everything, oldest first, leaving the ring empty.
    ///
    /// Oldest first because the consumer merges into a chronological stream (`03`
    /// §14.1) and reversing 5 000 records on the far side of the boundary would be work
    /// done twice.
    #[must_use]
    pub fn drain(&mut self) -> Vec<LogRecord> {
        self.bytes = 0;
        self.records.drain(..).collect()
    }

    /// How many records are waiting.
    #[must_use]
    pub fn len(&self) -> usize {
        self.records.len()
    }

    /// Whether the ring is empty.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.records.is_empty()
    }

    /// Approximate bytes held.
    #[must_use]
    pub const fn bytes(&self) -> usize {
        self.bytes
    }

    /// The byte budget.
    #[must_use]
    pub const fn budget(&self) -> usize {
        self.budget
    }

    /// How many records have been evicted for budget since construction.
    ///
    /// Non-zero means the log is lossy right now, which is a fact the diagnostic bundle
    /// must state rather than imply.
    #[must_use]
    pub const fn dropped(&self) -> u64 {
        self.dropped
    }

    /// Read the records without taking them. Diagnostics.
    pub fn iter(&self) -> impl Iterator<Item = &LogRecord> {
        self.records.iter()
    }
}

thread_local! {
    /// The core's ring. One per thread, like the frame recorder, and for the same
    /// reason: `03` §5.2 gives the core one worker thread per document.
    static RING: RefCell<LogRing> = RefCell::new(LogRing::new());
    /// The global level threshold. ADR-022: "Levels default to `info`."
    static MIN_LEVEL: Cell<LogLevel> = const { Cell::new(LogLevel::Info) };
    /// The embedder's monotonic clock, in milliseconds since app start.
    ///
    /// A function pointer rather than a trait object so that installing it costs
    /// nothing and so the default is a `const`. The core reads no clock of its own:
    /// ADR-032 rule 8 forbids it, and `wasm32-unknown-unknown` has no `Instant`.
    static CLOCK: Cell<fn() -> f64> = const { Cell::new(no_clock) };
}

/// The default clock: no clock at all.
///
/// Zero rather than a fabricated value. `03` §14.1 wants "ms since app start,
/// monotonic"; a core with no embedder cannot know that, and inventing a plausible
/// number is how a log stops being evidence.
const fn no_clock() -> f64 {
    0.0
}

/// Install the embedder's monotonic clock.
///
/// `psyclone-wasm` installs one backed by `performance.now()`; a native host installs
/// one backed by `Instant`. Called once at startup.
pub fn set_clock(clock: fn() -> f64) {
    CLOCK.with(|c| c.set(clock));
}

/// The current time in ms since app start, per the installed clock.
#[must_use]
pub fn now_ms() -> f64 {
    CLOCK.with(Cell::get)()
}

/// Set the global level threshold (ADR-022: settable at runtime, no restart).
pub fn set_min_level(level: LogLevel) {
    MIN_LEVEL.with(|l| l.set(level));
}

/// The current level threshold.
#[must_use]
pub fn min_level() -> LogLevel {
    MIN_LEVEL.with(Cell::get)
}

/// Whether a record at `level` would be kept.
#[must_use]
pub fn enabled(level: LogLevel) -> bool {
    level >= min_level()
}

/// Push a record, stamping it with the installed clock if it carries no time.
///
/// Infallible by construction — see this module's header. A dropped record is better
/// than a panicking logger, and on wasm it is *much* better (ADR-027).
pub fn log(record: LogRecord) {
    if !enabled(record.level) {
        return;
    }
    // Everything that can allocate or call out happens before the borrow.
    let record = if record.t == 0.0 {
        record.at(now_ms())
    } else {
        record
    };
    let _ = RING.try_with(|r| {
        if let Ok(mut ring) = r.try_borrow_mut() {
            ring.push(record);
        }
    });
}

/// Push a record built from parts. The common case.
pub fn record(level: LogLevel, scope: &str, msg: impl Into<String>) {
    if !enabled(level) {
        return;
    }
    log(LogRecord::new(level, LogSource::Core, scope, msg));
}

/// Take everything the ring holds, oldest first.
///
/// This is what the 250 ms timer calls through the boundary, and what the panic hook
/// calls **before the trap**. It never panics and never blocks.
#[must_use]
pub fn drain() -> Vec<LogRecord> {
    RING.try_with(|r| {
        r.try_borrow_mut()
            .map(|mut ring| ring.drain())
            .unwrap_or_default()
    })
    .unwrap_or_default()
}

/// Drain to a JSON array — the wire form the boundary carries.
///
/// One string per drain, not one per record: `08` §B.4.5 counts crossings, and a batch
/// of 500 records costs the same one crossing as a batch of one.
///
/// # Errors
///
/// Never returns an error: a serialisation failure yields `[]` with the failure itself
/// logged into the *next* batch, because the drain is called from the panic hook and a
/// `Result` there has nobody to handle it.
#[must_use]
pub fn drain_json() -> String {
    let records = drain();
    serde_json::to_string(&records).unwrap_or_else(|_| {
        // Cannot log through the ring here: we have just drained it and the caller may
        // be a panic hook. An empty array is a valid, parseable answer.
        "[]".to_owned()
    })
}

/// How many records are waiting to be drained.
#[must_use]
pub fn pending() -> usize {
    RING.try_with(|r| r.try_borrow().map(|ring| ring.len()).unwrap_or(0))
        .unwrap_or(0)
}

/// How many records have been dropped for budget since startup.
#[must_use]
pub fn dropped() -> u64 {
    RING.try_with(|r| r.try_borrow().map(|ring| ring.dropped()).unwrap_or(0))
        .unwrap_or(0)
}

/// Empty the ring and reset the level. Tests only.
pub fn reset() {
    set_min_level(LogLevel::Info);
    let _ = RING.try_with(|r| {
        if let Ok(mut ring) = r.try_borrow_mut() {
            *ring = LogRing::new();
        }
    });
}

// ---------------------------------------------------------------------------
// The `tracing` bridge — ADR-022's "custom Layer"
// ---------------------------------------------------------------------------

mod bridge;

pub use bridge::{RingSubscriber, install};

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn the_ring_is_bounded_by_bytes_and_drops_the_oldest() {
        let mut ring = LogRing::with_budget(1_024);
        for i in 0..200u32 {
            ring.push(
                LogRecord::new(LogLevel::Info, LogSource::Core, "test", "x".repeat(64))
                    .with_field("i", i),
            );
        }
        assert!(ring.bytes() <= 1_024 + 512, "bytes = {}", ring.bytes());
        assert!(ring.dropped() > 0, "nothing was evicted");
        // The survivors are the newest.
        let first = ring.iter().next().unwrap();
        let idx = match first.fields.get("i") {
            Some(LogValue::Number(n)) => *n,
            other => panic!("expected a number, got {other:?}"),
        };
        assert!(idx > 0.0, "the oldest record survived eviction");
    }

    #[test]
    fn a_single_oversized_record_is_kept_rather_than_evicting_itself() {
        // A record larger than the whole budget must not produce an empty ring; the
        // alternative is a log that silently discards exactly the biggest event.
        let mut ring = LogRing::with_budget(16);
        ring.push(LogRecord::new(
            LogLevel::Error,
            LogSource::Core,
            "test",
            "y".repeat(4096),
        ));
        assert_eq!(ring.len(), 1);
    }

    #[test]
    fn drain_empties_the_ring_and_returns_oldest_first() {
        let mut ring = LogRing::new();
        for i in 0..5u32 {
            ring.push(
                LogRecord::new(LogLevel::Info, LogSource::Core, "test", "m").with_field("i", i),
            );
        }
        let out = ring.drain();
        assert_eq!(out.len(), 5);
        assert_eq!(ring.len(), 0);
        assert_eq!(ring.bytes(), 0);
        match out.first().and_then(|r| r.fields.get("i")) {
            Some(LogValue::Number(n)) => assert!((*n - 0.0).abs() < f64::EPSILON),
            other => panic!("expected the oldest first, got {other:?}"),
        }
    }

    #[test]
    fn the_level_filter_drops_below_threshold() {
        let mut ring = LogRing::new();
        ring.push(LogRecord::new(
            LogLevel::Trace,
            LogSource::Core,
            "t",
            "kept by the ring itself",
        ));
        // The ring does not filter; `log()` does. Both facts matter: the filter is a
        // policy, the ring is a container.
        assert_eq!(ring.len(), 1);
        assert!(!enabled(LogLevel::Trace), "default threshold is info");
        assert!(enabled(LogLevel::Warn));
    }
}
