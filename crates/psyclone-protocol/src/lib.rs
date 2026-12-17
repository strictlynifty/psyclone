//! `psyclone-protocol` — the boundary contract.
//!
//! Spec: [`03-Architecture-Overview.md` §6.3 (command envelope), §6.4 (change
//! notification), §6.6 (error model), §6.7 (versioning the boundary)] and ADR-021.
//!
//! This crate is **layer 1** of the layer cake (`03` §2). It depends on nothing in the
//! workspace and knows nothing about tiles, pixels or embedders. Everything here is
//! `#[derive(TS)]` so `pnpm codegen:types` can emit `packages/shared-types` — whose
//! output is committed and drift-checked in CI (`03` §6.7).
//!
//! Phase 0 scope (`09` §4 P0-03, P0-07 and `09` §5 day 3): **one** command (`Ping`),
//! **one** query (`Version`), one notification, the envelope shapes, and the full
//! `PsyError` code table. The rest of `03` §6.3's `Command` union is Phase 1 work and
//! is deliberately absent rather than stubbed — an incomplete union that compiles is
//! worse than an honest one that does not pretend.
//!
//! `09` §4 **P0-30** adds the identity and ordering primitives Spine **A7** adopted:
//! [`id`] (ULID node identity, ADR-029), [`order`] (the base-95 fractional index and the
//! atomic `(parent, frac)` position, ADR-030) and [`patch`] (the five-member write
//! vocabulary, ADR-032). They live here rather than in `psyclone-core` because they are
//! wire types — they cross the boundary in commands, notifications and the `.psy`
//! manifest — and because `03` §2 puts the wire contract at layer 1.

//! `09` §4 **P0-17**/**P0-18**/**P0-19**/**P0-20** add the instrumentation vocabulary:
//! [`perf`] (`08` §B.4.1's `FrameRecord`, §B.4.2's `Phase`, §B.4.5's `BoundaryClass`),
//! [`log`] (`03` §14.1's `LogRecord`) and [`boundary`] — the crossing manifest this
//! crate's `build.rs` generates from the wasm boundary's own source. They are wire types
//! for the same reason everything else here is: both languages write them, and a
//! hand-copied enum in the second language is a drift bug waiting for a rename.

#![forbid(unsafe_code)]

pub mod boundary;
pub mod boundary_scan;
pub mod envelope;
pub mod error;
pub mod geometry;
pub mod id;
pub mod log;
pub mod order;
pub mod patch;
pub mod perf;
pub mod version;

mod ts_brand;

pub use boundary::BoundaryFn;
pub use envelope::{
    BatchAck, BrushSpec, ChangeNotification, Command, CommandBatch, HistoryIntent, LayerMove,
    Query, QueryResult, TransactionMode,
};
pub use error::{PsyError, PsyErrorCode, PsyResult};
pub use geometry::{DevicePoint, DocPoint, DocRect, TileCoord, ViewPoint};
pub use id::{DocumentId, HistoryEntryId, LayerHandle, LayerId, Ulid};
pub use log::{LogLevel, LogRecord, LogSource, LogValue};
pub use order::{FracIndex, LayerPosition, rebalance};
pub use patch::{BlobSlot, ContentHash, Json, LayerSpec, Patch, PropertyPath};
pub use perf::{
    Backend, BoundaryClass, FRAME_PATH_PHASE_COUNT, FrameRecord, PHASE_COUNT, Phase, PhaseSpan,
    TileCacheSnapshot,
};
pub use version::{PROTOCOL_VERSION, ProtocolVersion};
