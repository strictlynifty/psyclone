//! The structured-log record — `09` §4 **P0-20**.
//!
//! Spec: [`03-Architecture-Overview.md` §14.1] and **ADR-022**.
//!
//! > "One log model across Rust and TypeScript. Rust uses `tracing` with a custom
//! > `Layer` that emits records into a ring buffer in WASM memory;
//! > `@psyclone/core-bindings` drains it on a 250 ms timer and merges it into the TS
//! > logger's stream, so a single chronological log covers both languages."
//!
//! "One log model" is the reason this type is here rather than in `psyclone-core`: the
//! record crosses the boundary, and `03` §2 puts the wire contract at layer 1. The ring
//! that holds them, the `tracing` layer that fills it and the drain are
//! `psyclone_core::log`; the TypeScript half is
//! `packages/core-bindings/src/log.ts`.
//!
//! # The privacy rule is part of the type's contract
//!
//! `03` §14.1: "**no user content in logs, ever** — no filenames (a stable hash
//! instead), no layer names, no text-layer contents, no clipboard data." ADR-022 makes
//! that load-bearing rather than aspirational: the diagnostic bundle is shown to the
//! user in full before it is sent, and a bundle that leaks document data would destroy
//! the trust mechanism that makes the bundle sendable at all. Nothing in this module
//! enforces it — a `String` cannot — so it is enforced at every call site, and
//! [`LogRecord::scope`] being a fixed dotted identifier rather than free text is the
//! part that *is* mechanical.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// **ADR-022's ring budget: 4 MiB.**
///
/// "a level-filtered subscriber writing into a **bounded in-memory ring buffer**
/// (default 4 MiB)". Bounded is the operative word: a log ring that can grow is a memory
/// leak with a plausible excuse, and this one lives in WASM linear memory inside a
/// 4 GiB address space (Spine C4).
pub const RING_BUDGET_BYTES: usize = 4 * 1024 * 1024;

/// **`03` §14.1's drain interval: 250 ms.**
///
/// "`@psyclone/core-bindings` drains it on a 250 ms timer and merges it into the TS
/// logger's stream". One crossing per drain regardless of how many records it carries,
/// which is `08` §B.4.5's batching rule applied to diagnostics.
pub const DRAIN_INTERVAL_MS: u32 = 250;

/// **`03` §14.1's host-side ring: 5 000 records**, "the user can export as a single file
/// with one click". This is the merged, both-languages ring on the TypeScript side, not
/// the core's byte-bounded one.
pub const HOST_RING_RECORDS: usize = 5_000;

/// Severity. `03` §14.1's five levels, ordered so that `>=` is a level filter.
///
/// ADR-022: "Levels default to `info`; a per-scope override is settable at runtime from
/// the Diagnostics panel without a restart."
#[derive(
    Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, TS,
)]
#[serde(rename_all = "lowercase")]
#[ts(export_to = "generated/")]
pub enum LogLevel {
    /// Firehose. Off in every shipped configuration.
    Trace,
    /// Developer detail.
    Debug,
    /// The default threshold.
    #[default]
    Info,
    /// Something recoverable happened that a user might notice.
    Warn,
    /// A defect, an `Err` the user will see, or a poison event.
    Error,
}

impl LogLevel {
    /// Every level, quietest first.
    pub const ALL: [Self; 5] = [
        Self::Trace,
        Self::Debug,
        Self::Info,
        Self::Warn,
        Self::Error,
    ];

    /// The lowercase wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Trace => "trace",
            Self::Debug => "debug",
            Self::Info => "info",
            Self::Warn => "warn",
            Self::Error => "error",
        }
    }

    /// Parse a wire name. `None` rather than a default, so a typo is visible.
    #[must_use]
    pub fn from_str_name(s: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|l| l.as_str() == s)
    }
}

/// Which process or language emitted the record — `03` §14.1's `src`.
///
/// The value exists so that one merged, chronological stream can still answer "where
/// did this come from", which is the whole point of merging the two languages'
/// streams in the first place.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "lowercase")]
#[ts(export_to = "generated/")]
pub enum LogSource {
    /// Electron main process.
    Main,
    /// The renderer's main thread.
    Renderer,
    /// A worker — usually the document worker (`03` §5.2).
    Worker,
    /// `psyclone-core`, through the `tracing` ring. The default, because that is the
    /// only source this crate's own records can have.
    #[default]
    Core,
    /// The GPU backend (`packages/gpu`).
    Gpu,
    /// The native `.node` addon (ADR-012).
    Native,
}

impl LogSource {
    /// Every source.
    pub const ALL: [Self; 6] = [
        Self::Main,
        Self::Renderer,
        Self::Worker,
        Self::Core,
        Self::Gpu,
        Self::Native,
    ];

    /// The lowercase wire name.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Main => "main",
            Self::Renderer => "renderer",
            Self::Worker => "worker",
            Self::Core => "core",
            Self::Gpu => "gpu",
            Self::Native => "native",
        }
    }
}

/// A structured field value — `03` §14.1's `Record<string, string | number | boolean>`.
///
/// Untagged, so the JSON is the value itself rather than `{"Text": "…"}`; the TS side
/// sees `string | number | boolean` and needs no decoder.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(untagged)]
#[ts(export_to = "generated/")]
pub enum LogValue {
    /// A textual field. **Never user content** (`03` §14.1).
    Text(String),
    /// A numeric field: a byte count, a tile index, a duration in ms.
    Number(f64),
    /// A flag.
    Bool(bool),
}

impl From<&str> for LogValue {
    fn from(v: &str) -> Self {
        Self::Text(v.to_owned())
    }
}
impl From<String> for LogValue {
    fn from(v: String) -> Self {
        Self::Text(v)
    }
}
impl From<f64> for LogValue {
    fn from(v: f64) -> Self {
        Self::Number(v)
    }
}
impl From<u32> for LogValue {
    fn from(v: u32) -> Self {
        Self::Number(f64::from(v))
    }
}
impl From<u64> for LogValue {
    #[allow(clippy::cast_precision_loss)] // a log field is diagnostic, not arithmetic
    fn from(v: u64) -> Self {
        Self::Number(v as f64)
    }
}
impl From<i64> for LogValue {
    #[allow(clippy::cast_precision_loss)] // as above
    fn from(v: i64) -> Self {
        Self::Number(v as f64)
    }
}
impl From<bool> for LogValue {
    fn from(v: bool) -> Self {
        Self::Bool(v)
    }
}

/// **`03` §14.1's `LogRecord`**, field for field.
///
/// The field names are the TypeScript ones because this type *is* the TypeScript
/// interface — `t`, not `t_ms`. A record is small and self-contained by design: the
/// drain moves them in batches across the boundary as one JSON array, which is one
/// crossing per drain regardless of how many records it carries (`08` §B.4.5's rule
/// that batching is what the budget rewards).
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct LogRecord {
    /// Milliseconds since app start, monotonic.
    ///
    /// Supplied by the embedder's clock (`psyclone_core::log::set_clock`), because the
    /// core reads no wall clock of its own: ADR-032 rule 8 forbids it for command
    /// application, and `wasm32-unknown-unknown` has no `std::time::Instant` regardless.
    /// Zero means "no clock was installed", which is honest rather than invented.
    pub t: f64,
    /// Severity.
    pub level: LogLevel,
    /// Which process or language emitted it.
    pub src: LogSource,
    /// A dotted identifier: `tiles.cache`, `psd.reader`, `gpu.present`. Also the
    /// `tracing` target or span name when the record came from a span (ADR-022).
    pub scope: String,
    /// The message. Developer-facing English; **never user content**.
    pub msg: String,
    /// Structured fields. Empty rather than absent, so the shape is uniform.
    pub fields: BTreeMap<String, LogValue>,
    /// The document this concerns, when it concerns one.
    pub doc_id: Option<String>,
}

impl LogRecord {
    /// A record with no fields and no document.
    #[must_use]
    pub fn new(
        level: LogLevel,
        src: LogSource,
        scope: impl Into<String>,
        msg: impl Into<String>,
    ) -> Self {
        Self {
            t: 0.0,
            level,
            src,
            scope: scope.into(),
            msg: msg.into(),
            fields: BTreeMap::new(),
            doc_id: None,
        }
    }

    /// Attach one structured field. Chainable.
    #[must_use]
    pub fn with_field(mut self, key: impl Into<String>, value: impl Into<LogValue>) -> Self {
        self.fields.insert(key.into(), value.into());
        self
    }

    /// Stamp the monotonic timestamp.
    #[must_use]
    pub const fn at(mut self, t_ms: f64) -> Self {
        self.t = t_ms;
        self
    }

    /// An approximate heap cost, used by the ring to honour ADR-022's byte budget.
    ///
    /// Approximate on purpose: an exact figure would need to walk the allocator, and
    /// the budget exists to bound memory, not to be reported. It counts the struct plus
    /// every owned string, which is where the bytes actually are.
    #[must_use]
    pub fn approx_bytes(&self) -> usize {
        let fields: usize = self
            .fields
            .iter()
            .map(|(k, v)| {
                k.len()
                    + match v {
                        LogValue::Text(s) => s.len(),
                        LogValue::Number(_) | LogValue::Bool(_) => 8,
                    }
                    + 32 // per-entry map overhead
            })
            .sum();
        core::mem::size_of::<Self>()
            + self.scope.len()
            + self.msg.len()
            + self.doc_id.as_ref().map_or(0, String::len)
            + fields
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn levels_order_so_that_ge_is_a_filter() {
        assert!(LogLevel::Error > LogLevel::Warn);
        assert!(LogLevel::Warn > LogLevel::Info);
        assert!(LogLevel::Info > LogLevel::Debug);
        assert!(LogLevel::Debug > LogLevel::Trace);
        assert_eq!(LogLevel::default(), LogLevel::Info, "ADR-022: default info");
    }

    #[test]
    fn level_names_round_trip() {
        for l in LogLevel::ALL {
            assert_eq!(LogLevel::from_str_name(l.as_str()), Some(l));
        }
        assert_eq!(LogLevel::from_str_name("fatal"), None);
    }

    /// `03` §14.1's six sources, spelled as the TypeScript union spells them.
    #[test]
    fn sources_match_the_typescript_union() {
        let names: Vec<&str> = LogSource::ALL.into_iter().map(LogSource::as_str).collect();
        assert_eq!(
            names,
            ["main", "renderer", "worker", "core", "gpu", "native"]
        );
    }

    #[test]
    fn a_record_serialises_to_the_03_14_1_shape() {
        let r = LogRecord::new(LogLevel::Warn, LogSource::Core, "tiles.cache", "evicted")
            .with_field("bytes", 4096_u32)
            .with_field("spilled", true)
            .at(12.5);
        let s = serde_json::to_string(&r).unwrap();
        assert!(s.contains(r#""t":12.5"#), "{s}");
        assert!(s.contains(r#""level":"warn""#), "{s}");
        assert!(s.contains(r#""src":"core""#), "{s}");
        assert!(s.contains(r#""scope":"tiles.cache""#), "{s}");
        // Untagged values: the JSON is the value, not a wrapper.
        assert!(s.contains(r#""bytes":4096.0"#), "{s}");
        assert!(s.contains(r#""spilled":true"#), "{s}");
        let back: LogRecord = serde_json::from_str(&s).unwrap();
        assert_eq!(back, r);
    }

    #[test]
    fn approx_bytes_grows_with_content() {
        let small = LogRecord::new(LogLevel::Info, LogSource::Core, "a", "b");
        let big = LogRecord::new(LogLevel::Info, LogSource::Core, "a", "b".repeat(1000))
            .with_field("k", "v".repeat(100));
        assert!(big.approx_bytes() > small.approx_bytes() + 1000);
    }
}
