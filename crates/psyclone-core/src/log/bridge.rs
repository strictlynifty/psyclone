//! The `tracing` → [`LogRing`](super::LogRing) subscriber — **ADR-022**'s custom layer.
//!
//! > "**Rust core:** `tracing` with structured spans, compiled to a level-filtered
//! > subscriber writing into a **bounded in-memory ring buffer** (default 4 MiB) …
//! > **Span names match the phase markers in Part B §4 so a log and a trace are the same
//! > vocabulary.**" — ADR-022
//!
//! That last sentence is implemented literally here: when a span's name parses as a
//! [`Phase`] (`08` §B.4.2), entering and exiting it also writes a
//! [`PhaseSpan`](psyclone_protocol::perf::PhaseSpan) into the current
//! [`FrameRecord`](psyclone_protocol::perf::FrameRecord). So
//!
//! ```ignore
//! let _s = tracing::info_span!("CompositeBuild").entered();
//! ```
//!
//! costs one span and produces *both* a log-visible scope and a frame-timing phase —
//! which is what stops the two instrumentation systems disagreeing about what happened,
//! and what makes the dev-build `performance.measure` bridge on the TypeScript side
//! (P0-18) show the same intervals Chrome's own timeline shows.
//!
//! # Why a `Subscriber` rather than a `tracing-subscriber` `Layer`
//!
//! ADR-022 says "custom `Layer`"; `tracing-subscriber` — the crate that defines `Layer`
//! — is **not** a dependency and adding it would be a new dependency under ADR-025 plus
//! a meaningful addition to the wasm artifact for a registry, a filter engine and a
//! formatter we do not use. The `Subscriber` trait is in `tracing` itself and is all
//! this needs. The behaviour ADR-022 specifies is unchanged; only the trait name is.
//! Recorded rather than assumed: see `CHANGELOG.md`.

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};

use psyclone_protocol::log::{LogLevel, LogRecord, LogSource, LogValue};
use psyclone_protocol::perf::Phase;
use tracing::field::{Field, Visit};
use tracing::span::{Attributes, Id, Record};
use tracing::{Event, Level, Metadata, Subscriber};

/// The subscriber that fills the ring.
///
/// Stateless apart from the span-id counter: the ring, the span names and the enter
/// stack are thread-locals, because `03` §5.2 gives the core one thread per document
/// worker and a shared map would put a lock on a path that logs.
#[derive(Debug, Default)]
pub struct RingSubscriber {
    next_id: AtomicU64,
}

impl RingSubscriber {
    /// A fresh subscriber.
    #[must_use]
    pub fn new() -> Self {
        Self {
            next_id: AtomicU64::new(1),
        }
    }
}

thread_local! {
    /// Span id → span name, so `exit` can tell whether the span was a phase.
    static SPAN_NAMES: RefCell<HashMap<u64, &'static str>> = RefCell::new(HashMap::new());
    /// The enter stack: (span id, entry time in µs).
    static SPAN_STACK: RefCell<Vec<(u64, u64)>> = const { RefCell::new(Vec::new()) };
}

/// Install this subscriber as the process-wide `tracing` default.
///
/// Returns `false` if a subscriber was already installed — which is not an error worth
/// failing a boot over, and definitely not worth a panic on a target where a panic is
/// fatal to the document (ADR-027).
pub fn install() -> bool {
    tracing::subscriber::set_global_default(RingSubscriber::new()).is_ok()
}

impl Subscriber for RingSubscriber {
    fn enabled(&self, metadata: &Metadata<'_>) -> bool {
        super::enabled(map_level(*metadata.level()))
    }

    fn new_span(&self, span: &Attributes<'_>) -> Id {
        let raw = self.next_id.fetch_add(1, Ordering::Relaxed);
        let name = span.metadata().name();
        SPAN_NAMES.with(|m| {
            if let Ok(mut map) = m.try_borrow_mut() {
                map.insert(raw, name);
            }
        });
        // `Id::from_u64` rejects 0; the counter starts at 1 and only grows.
        Id::from_u64(raw.max(1))
    }

    fn record(&self, _span: &Id, _values: &Record<'_>) {
        // Span field recording is not carried into the log ring: `03` §14.1's record has
        // no span-field slot, and inventing one here would make the Rust and TypeScript
        // shapes differ, which is precisely what P0-20 exists to prevent.
    }

    fn record_follows_from(&self, _span: &Id, _follows: &Id) {}

    fn event(&self, event: &Event<'_>) {
        let meta = event.metadata();
        let level = map_level(*meta.level());
        if !super::enabled(level) {
            return;
        }

        let mut visitor = RecordVisitor::default();
        event.record(&mut visitor);

        // `03` §14.1's `scope` is "'tiles.cache', 'psd.reader', 'gpu.present'" — a
        // dotted identifier. `tracing`'s target defaults to the module path, which is
        // exactly that shape, and an explicit `target:` overrides it.
        let mut record = LogRecord::new(level, LogSource::Core, meta.target(), visitor.message);
        record.fields = visitor.fields;
        super::log(record);
    }

    fn enter(&self, span: &Id) {
        let now = now_us();
        SPAN_STACK.with(|s| {
            if let Ok(mut stack) = s.try_borrow_mut() {
                stack.push((span.into_u64(), now));
            }
        });
    }

    fn exit(&self, span: &Id) {
        let end = now_us();
        let raw = span.into_u64();
        let begin = SPAN_STACK.with(|s| {
            s.try_borrow_mut().ok().and_then(|mut stack| {
                // Search from the top: spans nest, and a mismatched exit must not
                // silently consume an unrelated entry.
                let pos = stack.iter().rposition(|(id, _)| *id == raw)?;
                Some(stack.remove(pos).1)
            })
        });
        let Some(begin) = begin else { return };

        // ADR-022: "Span names match the phase markers in Part B §4." When they do, the
        // span is also a frame-timing phase (`08` §B.4.2).
        let name = SPAN_NAMES.with(|m| m.try_borrow().ok().and_then(|map| map.get(&raw).copied()));
        if let Some(phase) = name.and_then(Phase::from_str_name) {
            crate::perf::phase(phase, begin, end);
        }
    }

    fn try_close(&self, span: Id) -> bool {
        SPAN_NAMES.with(|m| {
            if let Ok(mut map) = m.try_borrow_mut() {
                map.remove(&span.into_u64());
            }
        });
        false
    }
}

/// The installed clock, in microseconds. See [`super::set_clock`].
fn now_us() -> u64 {
    let ms = super::now_ms();
    #[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
    // A negative or NaN clock is an embedder bug; 0 is the honest answer and cannot
    // produce a nonsense duration downstream, where `saturating_sub` handles it.
    if ms.is_finite() && ms > 0.0 {
        (ms * 1_000.0) as u64
    } else {
        0
    }
}

/// `tracing`'s five levels are `03` §14.1's five levels.
const fn map_level(level: Level) -> LogLevel {
    match level {
        Level::TRACE => LogLevel::Trace,
        Level::DEBUG => LogLevel::Debug,
        Level::INFO => LogLevel::Info,
        Level::WARN => LogLevel::Warn,
        Level::ERROR => LogLevel::Error,
    }
}

/// Collects an event's fields into `03` §14.1's `msg` + `fields`.
#[derive(Default)]
struct RecordVisitor {
    message: String,
    fields: std::collections::BTreeMap<String, LogValue>,
}

impl RecordVisitor {
    fn put(&mut self, field: &Field, value: LogValue) {
        if field.name() == "message"
            && let LogValue::Text(s) = value
        {
            self.message = s;
            return;
        }
        self.fields.insert(field.name().to_owned(), value);
    }
}

impl Visit for RecordVisitor {
    fn record_debug(&mut self, field: &Field, value: &dyn std::fmt::Debug) {
        self.put(field, LogValue::Text(format!("{value:?}")));
    }
    fn record_str(&mut self, field: &Field, value: &str) {
        self.put(field, LogValue::Text(value.to_owned()));
    }
    fn record_bool(&mut self, field: &Field, value: bool) {
        self.put(field, LogValue::Bool(value));
    }
    fn record_f64(&mut self, field: &Field, value: f64) {
        self.put(field, LogValue::Number(value));
    }
    #[allow(clippy::cast_precision_loss)] // a log field is diagnostic, not arithmetic
    fn record_i64(&mut self, field: &Field, value: i64) {
        self.put(field, LogValue::Number(value as f64));
    }
    #[allow(clippy::cast_precision_loss)] // as above
    fn record_u64(&mut self, field: &Field, value: u64) {
        self.put(field, LogValue::Number(value as f64));
    }
}
