//! The instrumentation vocabulary — `09` §4 **P0-17**, **P0-18**, **P0-19**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.1] (the `FrameRecord` ring),
//! [`§B.4.2`] (the per-phase marker enum), [`§B.4.5`] (the boundary-crossing counter)
//! and [`§B.3`] cost centre 3.
//!
//! # Why these types are in the *protocol* crate
//!
//! §B.4.1 asks for a record "written from both Rust and TypeScript into the **same**
//! shared record", and §B.4.2 for "**one** enum, used by both languages, so a Rust span
//! and a JS mark share a vocabulary and a timeline". Two hand-written copies of an
//! enum in two languages is exactly the drift `03` §6.7 makes impossible for the rest
//! of the wire contract, so the vocabulary lives here and reaches TypeScript through
//! `pnpm codegen:types` like everything else. CLAUDE.md §10: hand-editing
//! `packages/shared-types` is a build failure.
//!
//! Nothing here is a *command*. These types never travel in a `CommandBatch`; they are
//! the diagnostic surface `03` §14.2's HUD, ADR-022's diagnostic bundle and `10` §10.4's
//! `bench/history.ndjson` all read. They are wire types nonetheless, because they cross
//! the boundary in both directions.
//!
//! # What is deliberately *not* here
//!
//! No clock. The core never reads wall time — ADR-032 rule 8 ("no ambient UI state, no
//! wall clock") is a correctness property of command application, and
//! `wasm32-unknown-unknown` has no `std::time::Instant` anyway. Every timestamp in a
//! [`FrameRecord`] is supplied by the caller in microseconds, which on the wasm target
//! means `performance.now() * 1000` and on a native target means an `Instant` delta.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// The per-phase marker enum — **`08` §B.4.2**, verbatim and in order.
///
/// > `InputDrain` → `StrokeSolve` → `DabRaster` → `TileCommit` → `DirtyRectUnion` →
/// > `MipInvalidate` → `CompositeBuild` → `GpuUpload` → `GpuSubmit` → `Present`, plus
/// > the off-path phases `FilterEval`, `ScratchWrite`, `ScratchRead`, `CodecDecode`,
/// > `CodecEncode`, `ThumbnailRefresh`, `ShaderCompile`.
///
/// **The variant names are also the `tracing` span names** (§B.4.2: "Phase names are
/// identical to ADR-022's `tracing` span names") and the `performance.mark` names the
/// dev bridge emits, so one string identifies the same work in a Rust span, a Chrome
/// DevTools timeline entry and a `FrameRecord` slot. Renaming a variant is a breaking
/// change to all three at once, which is the point.
///
/// The declaration order is load-bearing: [`Phase::index`] is the offset into
/// [`FrameRecord::phases`], so the first ten entries of that array are the frame path in
/// execution order and a HUD can render them as a stacked bar without a lookup table.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub enum Phase {
    /// Draining the pointer-event queue, including `getCoalescedEvents()`.
    InputDrain,
    /// Turning input samples into a dab schedule (`06` §2.2's spacing residual).
    StrokeSolve,
    /// Rasterising dabs into the accumulation buffer (`06` §2.7).
    DabRaster,
    /// Committing the accumulation buffer into COW tiles (Spine C5).
    TileCommit,
    /// Unioning and tile-aligning the frame's dirty rects (`05` §8).
    DirtyRectUnion,
    /// Invalidating the mip chain over the dirty region (Spine C2).
    MipInvalidate,
    /// Building the composite plan / render IR (`05` §8.2).
    CompositeBuild,
    /// Uploading tiles into atlas pages (Spine A1 rule 4).
    GpuUpload,
    /// Recording and submitting GPU work (`05` §9).
    GpuSubmit,
    /// Present / swap. The last on-path phase; `08` §B.4.3's pointer-to-photon ends here.
    Present,
    /// Filter or adjustment evaluation off the interaction path (`08` B.1 P7).
    FilterEval,
    /// Writing evicted tiles to the scratch store (Spine C4).
    ScratchWrite,
    /// Reading tiles back from the scratch store.
    ScratchRead,
    /// Decoding an image codec or a PSD (`07`).
    CodecDecode,
    /// Encoding an image codec or a `.psy` (`07`).
    CodecEncode,
    /// Refreshing a layer thumbnail from the top mip level (`08` B.1 P17).
    ThumbnailRefresh,
    /// Shader compilation — `08` §B.3 cost centre 4's "worst of all".
    ShaderCompile,
}

/// How many phases there are. The width of [`FrameRecord::phases`].
///
/// `08` §B.4.1 writes the field as `phases: [PhaseSpan; N]` and §B.4.2 fixes `N` by
/// listing the phases; this constant is that list's length and is asserted against
/// [`Phase::ALL`] in this module's tests.
pub const PHASE_COUNT: usize = 17;

/// **`08` §B.4.1's ring size: 600 frames — "5 s at 120 Hz".**
///
/// "allocated once, never resized". Both rings — `psyclone_core::perf::FrameRing` and
/// the TypeScript one in `packages/core-bindings/src/perf` — take their capacity from
/// here, so the two cannot disagree about how much history the HUD, the trace export
/// and ADR-022's diagnostic bundle are looking at.
pub const FRAME_RING_CAPACITY: usize = 600;

/// The number of phases that lie on the frame path (`InputDrain` … `Present`).
///
/// The remaining `PHASE_COUNT - FRAME_PATH_PHASE_COUNT` are §B.4.2's "off-path phases":
/// they are recorded in the same frame, but time spent in them is not charged against
/// `08` B.1's P3 frame-time budget, because by design they are not what the user is
/// waiting on.
pub const FRAME_PATH_PHASE_COUNT: usize = 10;

impl Phase {
    /// Every phase, in `08` §B.4.2's order.
    pub const ALL: [Self; PHASE_COUNT] = [
        Self::InputDrain,
        Self::StrokeSolve,
        Self::DabRaster,
        Self::TileCommit,
        Self::DirtyRectUnion,
        Self::MipInvalidate,
        Self::CompositeBuild,
        Self::GpuUpload,
        Self::GpuSubmit,
        Self::Present,
        Self::FilterEval,
        Self::ScratchWrite,
        Self::ScratchRead,
        Self::CodecDecode,
        Self::CodecEncode,
        Self::ThumbnailRefresh,
        Self::ShaderCompile,
    ];

    /// Offset into [`FrameRecord::phases`]. Stable; it is part of the wire contract.
    #[must_use]
    pub const fn index(self) -> usize {
        self as usize
    }

    /// The inverse of [`Phase::index`]. `None` for an out-of-range index — a foreign
    /// index is a protocol error, never a panic (ADR-021).
    #[must_use]
    pub const fn from_index(i: usize) -> Option<Self> {
        if i < PHASE_COUNT {
            // `Phase::ALL` is index-ordered, asserted in this module's tests.
            Some(Self::ALL[i])
        } else {
            None
        }
    }

    /// The `tracing` span name and the `performance.mark` name (§B.4.2).
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::InputDrain => "InputDrain",
            Self::StrokeSolve => "StrokeSolve",
            Self::DabRaster => "DabRaster",
            Self::TileCommit => "TileCommit",
            Self::DirtyRectUnion => "DirtyRectUnion",
            Self::MipInvalidate => "MipInvalidate",
            Self::CompositeBuild => "CompositeBuild",
            Self::GpuUpload => "GpuUpload",
            Self::GpuSubmit => "GpuSubmit",
            Self::Present => "Present",
            Self::FilterEval => "FilterEval",
            Self::ScratchWrite => "ScratchWrite",
            Self::ScratchRead => "ScratchRead",
            Self::CodecDecode => "CodecDecode",
            Self::CodecEncode => "CodecEncode",
            Self::ThumbnailRefresh => "ThumbnailRefresh",
            Self::ShaderCompile => "ShaderCompile",
        }
    }

    /// Parse a span name back into a phase. `None` for anything else — a `tracing` span
    /// that is not one of ours is not an error, it is simply not a phase.
    #[must_use]
    pub fn from_str_name(s: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|p| p.as_str() == s)
    }

    /// Whether this phase is on the frame path (`InputDrain` … `Present`).
    #[must_use]
    pub const fn is_frame_path(self) -> bool {
        self.index() < FRAME_PATH_PHASE_COUNT
    }
}

/// One phase's occupancy within one frame — `08` §B.4.1's `PhaseSpan`.
///
/// A phase may be entered more than once in a frame (three composite passes, two
/// scratch writes), so a span is an *accumulator*, not a single interval: `begin_us` is
/// the first entry, `total_us` the summed duration, `entries` the count. Summing
/// durations rather than taking `last_end - first_begin` is what keeps the numbers
/// meaningful when phases interleave, which they will as soon as there is a scheduler.
///
/// Times are microseconds **relative to [`FrameRecord::begin_ts_us`]**, which is what
/// lets them be `u32`: 2³² µs is 71 minutes, and a frame that long has larger problems.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct PhaseSpan {
    /// Microseconds from the frame's begin to the *first* entry into this phase.
    pub begin_us: u32,
    /// Summed microseconds spent in this phase during the frame.
    pub total_us: u32,
    /// How many times the phase was entered. Zero means "not entered this frame".
    pub entries: u16,
}

impl PhaseSpan {
    /// An unentered phase.
    pub const EMPTY: Self = Self {
        begin_us: 0,
        total_us: 0,
        entries: 0,
    };

    /// Whether the phase was entered at all this frame.
    #[must_use]
    pub const fn is_entered(self) -> bool {
        self.entries > 0
    }
}

/// Which GPU backend produced the frame — `08` §B.4.3's Frame section.
///
/// `WebGpuCompat` is a distinct value rather than a flag on `WebGpu` because
/// compatibility mode has different limits, and a frame time that is only explicable by
/// the backend must be attributable to it without a second lookup.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub enum Backend {
    /// No GPU work in this frame, or no backend selected yet. Phase 0's honest answer.
    #[default]
    #[serde(rename = "none")]
    None,
    /// WebGPU (Spine §3's primary).
    #[serde(rename = "webgpu")]
    WebGpu,
    /// WebGPU compatibility mode.
    #[serde(rename = "webgpu-compat")]
    WebGpuCompat,
    /// WebGL2 (Spine C7's mandatory fallback).
    #[serde(rename = "webgl2")]
    WebGl2,
}

/// The tile-cache counters carried in every frame — `08` §B.4.1's `cache` field,
/// with the fields §B.4.3 names.
///
/// This is a **snapshot for diagnostics**, not the cache itself: `04` §5.5 owns
/// `TileCache` and its invariants. The accounting rule it copies is the one §B.4.3
/// calls "the earliest warning system we have" — `resident_bytes` counts each unique
/// payload **once** while `logical_bytes` ignores sharing, so `logical / resident` is
/// the COW sharing factor, and a sharing factor collapsing toward 1.0 during a stroke
/// means write amplification has begun.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct TileCacheSnapshot {
    /// Unique payload bytes. Shared tiles counted once (`04` §5.5).
    // `03` §6.2's convention: a `u64` crosses as `number`. A byte count above 2^53 is
    // 8 petabytes, which is not a tile cache.
    #[ts(type = "number")]
    pub resident_bytes: u64,
    /// Bytes ignoring sharing. Diagnostics only.
    #[ts(type = "number")]
    pub logical_bytes: u64,
    /// The `MemoryBroker`'s current grant (`03` §5.1), not a fixed entitlement.
    #[ts(type = "number")]
    pub budget_bytes: u64,
    /// Bytes pinned by an open lease or by the viewport (`08` B.2.3's gate).
    #[ts(type = "number")]
    pub pinned_bytes: u64,
    /// Cache hits this frame.
    pub hits: u32,
    /// Cache misses this frame.
    pub misses: u32,
    /// Evictions this frame.
    pub evictions: u32,
}

/// **`08` §B.4.1's `FrameRecord`**, field for field.
///
/// One entry in the 600-frame ring (5 s at 120 Hz) that
/// `psyclone_core::perf::FrameRing` and `packages/core-bindings/src/perf` both write.
/// §B.4.1's closing sentence is the design constraint: "In release builds the counters
/// are plain integer increments — cheap enough to leave on permanently, which is the
/// point: **the harness is not a debug build feature**, because the frames that matter
/// happen on users' machines."
///
/// Everything is a plain integer for that reason. There is no `String`, no `Vec` and no
/// `Option` in this struct, so writing a field is a store and a frame is a fixed-size
/// slot that can be reused without allocating.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub struct FrameRecord {
    /// Monotonic frame counter, assigned by whoever opened the frame.
    // `03` §6.2's convention for a Rust `u64` on the wire: `number`, "safe as a JS
    // number below 2^53". A frame id at 120 Hz reaches 2^53 in 2.4 million years and a
    // microsecond clock in 285; `bigint` would cost an allocation per field on a path
    // that exists to be cheap.
    #[ts(type = "number")]
    pub frame_id: u64,
    /// Frame start, µs on the caller's monotonic clock.
    #[ts(type = "number")]
    pub begin_ts_us: u64,
    /// Present time, µs on the same clock. Zero until the frame is closed.
    #[ts(type = "number")]
    pub present_ts_us: u64,
    /// Per-phase occupancy, indexed by [`Phase::index`].
    ///
    /// A fixed-width array in Rust and `PhaseSpan[]` in TypeScript: `ts-rs` has no
    /// fixed-length array type to emit, and [`PHASE_COUNT`] is exported alongside so the
    /// TypeScript side can assert the width rather than assume it.
    #[ts(as = "Vec<PhaseSpan>")]
    pub phases: [PhaseSpan; PHASE_COUNT],
    /// Pointer events drained this frame.
    pub input_events: u16,
    /// Samples yielded by `getCoalescedEvents()` (`08` B.1 P1's mandatory API).
    pub coalesced_samples: u16,
    /// Dabs rasterised.
    pub dabs: u16,
    /// Tiles marked dirty.
    pub tiles_dirtied: u16,
    /// Tiles composited.
    pub tiles_composited: u16,
    /// Draw calls issued (`08` §B.3 cost centre 4).
    pub draw_calls: u16,
    /// Pipeline switches.
    pub pipeline_switches: u16,
    /// Bind-group switches.
    pub bind_switches: u16,
    /// Bytes uploaded to the GPU (`08` §B.3 cost centre 2).
    pub bytes_uploaded: u32,
    /// Bytes read back from the GPU.
    pub bytes_downloaded: u32,
    /// Bytes moved to or from the scratch store.
    pub bytes_scratch_io: u32,
    /// JS↔WASM crossings (`08` §B.4.5; budget [`BoundaryClass::per_frame_budget`]).
    pub crossings_js_wasm: u16,
    /// Renderer↔worker messages.
    pub crossings_worker: u16,
    /// Renderer↔main IPC round trips.
    pub crossings_ipc: u16,
    /// GPU time in nanoseconds, **only meaningful when `gpu_ns_valid`**.
    #[ts(type = "number")]
    pub gpu_ns: u64,
    /// §B.4.4: "a per-frame flag, never an assumption". Timestamp queries are optional
    /// on WebGPU and an extension on WebGL2, so **no automated gate may depend on
    /// `gpu_ns`** — the CPU-side proxies are what gate.
    pub gpu_ns_valid: bool,
    /// Tile-cache counters at the end of the frame.
    pub cache: TileCacheSnapshot,
    /// The mip level the viewport composited from (Spine C2).
    pub mip_level: u8,
    /// The backend that produced the frame.
    pub backend: Backend,
}

impl Default for FrameRecord {
    fn default() -> Self {
        Self::EMPTY
    }
}

impl FrameRecord {
    /// A zeroed record. `const`, so the ring can be filled without running code per slot.
    pub const EMPTY: Self = Self {
        frame_id: 0,
        begin_ts_us: 0,
        present_ts_us: 0,
        phases: [PhaseSpan::EMPTY; PHASE_COUNT],
        input_events: 0,
        coalesced_samples: 0,
        dabs: 0,
        tiles_dirtied: 0,
        tiles_composited: 0,
        draw_calls: 0,
        pipeline_switches: 0,
        bind_switches: 0,
        bytes_uploaded: 0,
        bytes_downloaded: 0,
        bytes_scratch_io: 0,
        crossings_js_wasm: 0,
        crossings_worker: 0,
        crossings_ipc: 0,
        gpu_ns: 0,
        gpu_ns_valid: false,
        cache: TileCacheSnapshot {
            resident_bytes: 0,
            logical_bytes: 0,
            budget_bytes: 0,
            pinned_bytes: 0,
            hits: 0,
            misses: 0,
            evictions: 0,
        },
        mip_level: 0,
        backend: Backend::None,
    };

    /// Wall time from begin to present, in microseconds. Zero for an open frame.
    ///
    /// Saturating rather than wrapping: a present timestamp that precedes the begin
    /// timestamp means the caller mixed two clocks, and reporting 0 is honest where a
    /// wrap would report 584,000 years.
    #[must_use]
    pub const fn duration_us(&self) -> u64 {
        self.present_ts_us.saturating_sub(self.begin_ts_us)
    }

    /// This frame's crossings for one boundary class.
    #[must_use]
    pub const fn crossings(&self, class: BoundaryClass) -> u16 {
        match class {
            BoundaryClass::JsWasm => self.crossings_js_wasm,
            BoundaryClass::WorkerMessage => self.crossings_worker,
            BoundaryClass::MainIpc => self.crossings_ipc,
        }
    }

    /// Whether any boundary class exceeded `08` §B.4.5's per-frame budget.
    #[must_use]
    pub fn exceeds_crossing_budget(&self) -> bool {
        BoundaryClass::ALL
            .into_iter()
            .any(|c| self.crossings(c) > c.per_frame_budget())
    }
}

/// A boundary class — **`08` §B.3 cost centre 3**, counted per `08` §B.4.5.
///
/// > "Each has a fixed cost that is independent of payload size, so **crossing count
/// > matters more than crossing size**."
///
/// The variants are exactly the three §B.4.5 gives budgets for. `CPU↔GPU submissions`
/// are cost centre 3 as well but are counted as `draw_calls` in [`FrameRecord`],
/// because that is the unit the GPU census benchmark (`08` B.5) asserts on.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/")]
pub enum BoundaryClass {
    /// A JS→WASM call. Counted inside the generated binding wrapper (P0-19).
    JsWasm,
    /// A renderer↔document-worker `postMessage`.
    WorkerMessage,
    /// A renderer↔main-process IPC round trip.
    MainIpc,
}

impl BoundaryClass {
    /// Every class.
    pub const ALL: [Self; 3] = [Self::JsWasm, Self::WorkerMessage, Self::MainIpc];

    /// **`08` §B.4.5's initial per-frame budgets**, "to be tuned against measurement
    /// rather than defended": ≤ 32 JS↔WASM crossings per frame on the interaction path,
    /// ≤ 8 worker messages, ≤ 4 renderer↔main IPC round trips.
    ///
    /// > "Batch operations count as one crossing regardless of how many tiles they
    /// > cover, which is precisely the behaviour the budget is designed to encourage."
    ///
    /// Whether they are achievable with the API as designed is **OQ-08-07**, answered
    /// by `bench/boundary-crossing-census` in Phase 1.
    #[must_use]
    pub const fn per_frame_budget(self) -> u16 {
        match self {
            Self::JsWasm => 32,
            Self::WorkerMessage => 8,
            Self::MainIpc => 4,
        }
    }

    /// The camelCase name used on the wire and as the TypeScript key.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::JsWasm => "jsWasm",
            Self::WorkerMessage => "workerMessage",
            Self::MainIpc => "mainIpc",
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn phase_all_is_index_ordered_and_complete() {
        assert_eq!(Phase::ALL.len(), PHASE_COUNT);
        for (i, p) in Phase::ALL.into_iter().enumerate() {
            assert_eq!(p.index(), i, "{p:?} is out of order");
            assert_eq!(Phase::from_index(i), Some(p));
        }
        assert_eq!(Phase::from_index(PHASE_COUNT), None);
    }

    /// `08` §B.4.2's frame path, in the order the document writes it.
    #[test]
    fn the_frame_path_is_the_first_ten_phases_in_spec_order() {
        let path: Vec<&str> = Phase::ALL
            .into_iter()
            .filter(|p| p.is_frame_path())
            .map(Phase::as_str)
            .collect();
        assert_eq!(
            path,
            [
                "InputDrain",
                "StrokeSolve",
                "DabRaster",
                "TileCommit",
                "DirtyRectUnion",
                "MipInvalidate",
                "CompositeBuild",
                "GpuUpload",
                "GpuSubmit",
                "Present",
            ]
        );
        assert_eq!(path.len(), FRAME_PATH_PHASE_COUNT);
    }

    #[test]
    fn span_names_round_trip() {
        for p in Phase::ALL {
            assert_eq!(Phase::from_str_name(p.as_str()), Some(p));
        }
        assert_eq!(Phase::from_str_name("NotAPhase"), None);
    }

    /// `08` §B.4.5's numbers, pinned. If these change, the TypeScript side changes with
    /// them through codegen — which is the property P0-19 exists to guarantee.
    #[test]
    fn per_frame_budgets_are_the_ones_in_b_4_5() {
        assert_eq!(BoundaryClass::JsWasm.per_frame_budget(), 32);
        assert_eq!(BoundaryClass::WorkerMessage.per_frame_budget(), 8);
        assert_eq!(BoundaryClass::MainIpc.per_frame_budget(), 4);
    }

    #[test]
    fn an_empty_record_is_within_budget_and_has_no_duration() {
        let r = FrameRecord::EMPTY;
        assert_eq!(r.duration_us(), 0);
        assert!(!r.exceeds_crossing_budget());
        assert!(r.phases.iter().all(|p| !p.is_entered()));
    }

    #[test]
    fn a_present_before_begin_reports_zero_rather_than_wrapping() {
        let r = FrameRecord {
            begin_ts_us: 1_000,
            present_ts_us: 500,
            ..FrameRecord::EMPTY
        };
        assert_eq!(r.duration_us(), 0);
    }

    #[test]
    fn the_crossing_budget_check_covers_every_class() {
        for class in BoundaryClass::ALL {
            let mut r = FrameRecord::EMPTY;
            let over = class.per_frame_budget() + 1;
            match class {
                BoundaryClass::JsWasm => r.crossings_js_wasm = over,
                BoundaryClass::WorkerMessage => r.crossings_worker = over,
                BoundaryClass::MainIpc => r.crossings_ipc = over,
            }
            assert!(r.exceeds_crossing_budget(), "{class:?} was not detected");
            assert_eq!(r.crossings(class), over);
        }
    }

    #[test]
    fn a_record_round_trips_through_json() {
        let mut r = FrameRecord::EMPTY;
        r.frame_id = 7;
        r.phases[Phase::Present.index()] = PhaseSpan {
            begin_us: 10,
            total_us: 20,
            entries: 1,
        };
        r.backend = Backend::WebGl2;
        let s = serde_json::to_string(&r).unwrap();
        assert!(s.contains(r#""backend":"webgl2""#), "{s}");
        let back: FrameRecord = serde_json::from_str(&s).unwrap();
        assert_eq!(back, r);
    }
}
