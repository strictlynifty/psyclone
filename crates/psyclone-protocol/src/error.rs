//! The error model across the FFI boundary.
//!
//! Spec: [`03-Architecture-Overview.md` §6.6] and **ADR-021**. Four rules, all of which
//! this module exists to make mechanical:
//!
//! 1. **No panic ever crosses the boundary.** Enforced in `psyclone-wasm` by
//!    `catch_unwind`, which converts a caught panic into [`PsyErrorCode::Internal`].
//! 2. **Every fallible core operation returns `Result<T, PsyError>`** with a **stable
//!    `u32` code** per variant, assigned once and never reused.
//! 3. TypeScript uses a discriminated-union `Result<T, E>`; `throw` is never control
//!    flow across a boundary. See `packages/core-bindings/src/protocol/result.ts`.
//! 4. **Errors carry structured context**, not just a string.
//!
//! The code numbers below are a **published table**. Adding a variant takes the next
//! free number. Removing one retires its number permanently. Renumbering is a breaking
//! protocol change (`03` §6.7) and requires a major bump.

use std::collections::BTreeMap;
use std::fmt;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The alias every fallible core operation returns (ADR-021 rule 2).
pub type PsyResult<T> = Result<T, PsyError>;

/// Stable identity of a failure.
///
/// The variant set mirrors `03` §6.6's `CoreErrorCode` exactly, plus ADR-021's
/// `Internal` for a caught panic. `#[non_exhaustive]` because `03` §6.7 allows a
/// *minor* bump to add codes: a TypeScript client that does not know a code must be
/// able to fall through to a generic branch rather than fail to compile.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[non_exhaustive]
#[serde(rename_all = "PascalCase")]
#[ts(export_to = "generated/")]
pub enum PsyErrorCode {
    /// The document id is unknown, or the document is in a state that forbids the op.
    InvalidDocument,
    /// A `LayerId` did not resolve — usually a concurrent delete (`03` §6.6).
    UnknownLayer,
    /// A `04` §10 invariant failed the debug-build check. Always a defect.
    InvariantViolation,
    /// `CommandBatch::base_revision` is behind the core. The UI is stale.
    RevisionConflict,
    /// Handshake failed per `03` §6.7's three-row table.
    ProtocolMismatch,
    /// A `TileView` outlived a `WebAssembly.Memory.grow()`. See `03` §6.5.
    MemoryEpochStale,
    /// The LRU byte ceiling (Spine C3) would be exceeded. **An expected error, never
    /// a panic** — this is what makes the hard budget enforceable (ADR-021).
    BudgetExceeded,
    /// OPFS or the Node FS scratch store failed (Spine C4).
    ScratchFailure,
    /// The scheduler superseded the job. Never surfaces to the user (`03` §6.6).
    Cancelled,
    /// Capability the current backend or bit depth cannot provide (Spine C7).
    UnsupportedFeature,
    /// A codec rejected the input. Carries the format tag and byte offset.
    CodecError,
    /// The instance is dead after a panic, trap or OOM. No further calls are valid.
    Poisoned,
    /// A caught panic (ADR-021 rule 1). The tile store survives; the operation does not.
    Internal,
}

impl PsyErrorCode {
    /// The stable wire number. **Assigned once, never reused.**
    ///
    /// Kept as an explicit `match` rather than a `#[repr(u32)]` discriminant so that
    /// reordering the enum cannot silently renumber the table.
    #[must_use]
    pub const fn code(self) -> u32 {
        match self {
            Self::InvalidDocument => 1001,
            Self::UnknownLayer => 1002,
            Self::InvariantViolation => 1003,
            Self::RevisionConflict => 1004,
            Self::ProtocolMismatch => 1005,
            Self::MemoryEpochStale => 1006,
            Self::BudgetExceeded => 1007,
            Self::ScratchFailure => 1008,
            Self::Cancelled => 1009,
            Self::UnsupportedFeature => 1010,
            Self::CodecError => 1011,
            Self::Poisoned => 1012,
            Self::Internal => 1013,
        }
    }

    /// The TypeScript discriminant string (`03` §6.6 `CoreErrorCode`).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::InvalidDocument => "InvalidDocument",
            Self::UnknownLayer => "UnknownLayer",
            Self::InvariantViolation => "InvariantViolation",
            Self::RevisionConflict => "RevisionConflict",
            Self::ProtocolMismatch => "ProtocolMismatch",
            Self::MemoryEpochStale => "MemoryEpochStale",
            Self::BudgetExceeded => "BudgetExceeded",
            Self::ScratchFailure => "ScratchFailure",
            Self::Cancelled => "Cancelled",
            Self::UnsupportedFeature => "UnsupportedFeature",
            Self::CodecError => "CodecError",
            Self::Poisoned => "Poisoned",
            Self::Internal => "Internal",
        }
    }

    /// Default retryability. `03` §6.6's table: a stale revision is retryable after a
    /// mirror refresh; a poisoned instance is not.
    #[must_use]
    pub const fn is_retryable(self) -> bool {
        matches!(
            self,
            Self::RevisionConflict
                | Self::BudgetExceeded
                | Self::MemoryEpochStale
                | Self::Cancelled
        )
    }

    /// Every code, in table order. Used by the protocol test that asserts the numbers
    /// are unique and by `10` §8.1's `every_error_code_is_reachable`.
    #[must_use]
    pub const fn all() -> &'static [Self] {
        &[
            Self::InvalidDocument,
            Self::UnknownLayer,
            Self::InvariantViolation,
            Self::RevisionConflict,
            Self::ProtocolMismatch,
            Self::MemoryEpochStale,
            Self::BudgetExceeded,
            Self::ScratchFailure,
            Self::Cancelled,
            Self::UnsupportedFeature,
            Self::CodecError,
            Self::Poisoned,
            Self::Internal,
        ]
    }
}

/// A structured context value. ADR-021 rule 4: a PSD parse failure must say *which
/// block at which offset*, which is the difference between a bug report we can act on
/// and one we cannot.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(untagged)]
#[ts(export_to = "generated/")]
pub enum ContextValue {
    /// A textual field: a format tag, a layer name, a path.
    Text(String),
    /// A numeric field: a byte offset, a tile index, a budget in bytes.
    Number(f64),
}

impl From<&str> for ContextValue {
    fn from(v: &str) -> Self {
        Self::Text(v.to_owned())
    }
}
impl From<String> for ContextValue {
    fn from(v: String) -> Self {
        Self::Text(v)
    }
}
impl From<u64> for ContextValue {
    #[allow(clippy::cast_precision_loss)] // context is diagnostic, not arithmetic
    fn from(v: u64) -> Self {
        Self::Number(v as f64)
    }
}
impl From<u32> for ContextValue {
    fn from(v: u32) -> Self {
        Self::Number(f64::from(v))
    }
}
impl From<i32> for ContextValue {
    fn from(v: i32) -> Self {
        Self::Number(f64::from(v))
    }
}

/// The error value that crosses every boundary.
///
/// Field-for-field the Rust side of `03` §6.6's `CoreError`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct PsyError {
    /// Stable identity (`03` §6.6).
    pub code: PsyErrorCode,
    /// The stable `u32` from [`PsyErrorCode::code`], carried on the wire so a client
    /// that does not know the variant name can still count and report it.
    pub numeric_code: u32,
    /// Developer-facing, English, **never shown raw to users**.
    pub message: String,
    /// Localisation key, set only when the user must be told something.
    pub user_message: Option<String>,
    /// Whether re-issuing the same operation can plausibly succeed.
    pub retryable: bool,
    /// ADR-021 rule 4.
    pub context: BTreeMap<String, ContextValue>,
    /// Which command in the batch failed (`03` §6.6).
    pub command_index: Option<u32>,
}

impl PsyError {
    /// Construct an error with the code's default retryability.
    #[must_use]
    pub fn new(code: PsyErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            numeric_code: code.code(),
            message: message.into(),
            user_message: None,
            retryable: code.is_retryable(),
            context: BTreeMap::new(),
            command_index: None,
        }
    }

    /// Attach one structured context field (ADR-021 rule 4). Chainable.
    #[must_use]
    pub fn with_context(mut self, key: impl Into<String>, value: impl Into<ContextValue>) -> Self {
        self.context.insert(key.into(), value.into());
        self
    }

    /// Name the failing command within its batch (`03` §6.6).
    #[must_use]
    pub const fn with_command_index(mut self, index: u32) -> Self {
        self.command_index = Some(index);
        self
    }

    /// Attach a localisable key for a message the user must actually see.
    #[must_use]
    pub fn with_user_message(mut self, key: impl Into<String>) -> Self {
        self.user_message = Some(key.into());
        self
    }

    /// ADR-021 rule 1: the conversion a caught panic goes through. The `backtrace_id`
    /// is the correlation handle reported through ADR-022's crash path; the panic
    /// payload itself is *not* put in `message` verbatim, because it can contain user
    /// data (a file path, a layer name).
    #[must_use]
    pub fn internal_from_panic(backtrace_id: impl Into<String>, what: &str) -> Self {
        Self::new(
            PsyErrorCode::Internal,
            format!("core panicked in {what}; the instance state was preserved"),
        )
        .with_context("backtrace_id", backtrace_id.into())
        .with_context("site", what)
    }
}

impl fmt::Display for PsyError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "{}({}): {}",
            self.code.as_str(),
            self.numeric_code,
            self.message
        )
    }
}

impl std::error::Error for PsyError {}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    /// The whole point of a stable table is that it stays a bijection.
    #[test]
    fn error_codes_are_unique_and_stable() {
        let mut seen = std::collections::BTreeSet::new();
        for c in PsyErrorCode::all() {
            assert!(seen.insert(c.code()), "duplicate code for {}", c.as_str());
        }
        assert_eq!(seen.len(), PsyErrorCode::all().len());
        // Pin the first and last numbers so a reordering shows up as a test diff.
        assert_eq!(PsyErrorCode::InvalidDocument.code(), 1001);
        assert_eq!(PsyErrorCode::Internal.code(), 1013);
    }

    #[test]
    fn budget_exceeded_is_an_error_value_not_a_panic() {
        // ADR-021: "Out-of-memory is a first-class expected error."
        let e = PsyError::new(PsyErrorCode::BudgetExceeded, "tile cache ceiling reached")
            .with_context("budget_bytes", 1_073_741_824_u64)
            .with_context("requested_bytes", 65_536_u64);
        assert!(e.retryable);
        assert_eq!(e.numeric_code, 1007);
        assert_eq!(e.context.len(), 2);
    }

    #[test]
    fn error_round_trips_through_json() {
        let e = PsyError::new(PsyErrorCode::CodecError, "bad PSD block")
            .with_context("format", "psd")
            .with_context("offset", 4096_u64)
            .with_command_index(3);
        let s = serde_json::to_string(&e).expect("serialize");
        let back: PsyError = serde_json::from_str(&s).expect("deserialize");
        assert_eq!(e, back);
        assert_eq!(back.command_index, Some(3));
    }
}
