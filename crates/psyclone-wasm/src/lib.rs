//! `psyclone-wasm` — the `wasm-bindgen` boundary.
//!
//! Spec: [`03-Architecture-Overview.md` §6.5] (zero-copy pixels and the memory-growth
//! hazard), [`§6.6`] (error model), **ADR-021**, **Spine Rule 1**.
//!
//! `03` §2.1: this crate exists so that `psyclone-core` never learns what it is
//! embedded in. Everything here is marshalling, guarding and counting.
//!
//! # ADR-021 rule 1 — no panic ever crosses the boundary
//!
//! Every exported function routes through [`guarded`], which wraps the body in
//! `catch_unwind` and converts a caught panic into `PsyError::Internal`. The point is
//! not tidiness: a `panic!` across `wasm-bindgen` aborts the WASM instance, and the
//! instance holds the entire tile store — so a bug in a filter kernel would otherwise
//! destroy the user's document.
//!
//! ## ⚠ Known gap on `wasm32-unknown-unknown` — ESCALATED, see `CHANGELOG.md`
//!
//! **`catch_unwind` does not catch on `wasm32-unknown-unknown` today.** The target's
//! precompiled `panic_unwind` is built with the `abort` strategy, so a `panic!` becomes
//! an `unreachable` trap and the instance dies. Verified on stable 1.95.0:
//!
//! ```text
//! $ RUSTFLAGS="-C panic=unwind -C target-feature=+exception-handling" \
//!     cargo build -p psyclone-wasm --target wasm32-unknown-unknown
//! error: the crate `panic_unwind` does not have the panic strategy `unwind`
//! ```
//!
//! Enabling it needs `-Z build-std`, which is nightly — and **Spine §5 pins Rust to
//! stable**. So ADR-021 rule 1 is currently satisfiable on the native targets
//! (`psyclone-napi`, `psyclone-uniffi`, every `cargo test`) and **not** on wasm.
//!
//! This is escalated rather than routed around (CLAUDE.md §2). What is in place
//! meanwhile is `03` §6.6's **Poison** path, which the architecture already specifies
//! for exactly this class of event: the panic hook reports the cause through
//! [`report_panic`] *before* the trap, `documentWorker.ts` converts the trap into a
//! `Poisoned` reply, and `WorkerHost` tears the worker down, respawns it and replays
//! from the last journal checkpoint (`03` §9.6). The document survives; the *instance*
//! does not. The guard below stays because it is correct on every other target and
//! becomes correct on wasm the day the toolchain allows it.
//!
//! # `03` §6.5 — the memory-growth guard, all three parts
//!
//! 1. **Epoch stamping.** [`memory_epoch`] is exported and incremented in the one place
//!    that ever grows the heap ([`psy_scratch_reserve`]). Every `TileView` on the
//!    TypeScript side records the epoch it was minted at.
//! 2. **Grow is deferred to a safepoint.** [`psy_scratch_reserve`] refuses with
//!    `BudgetExceeded` + `would_grow` context while any lease is open, rather than
//!    growing under a live view. The scheduler drains leases and retries
//!    (`crate::sched` in `psyclone-core` owns the queue in Phase 1).
//! 3. **Views are scoped, never stored.** Enforced on the TypeScript side by
//!    `withTiles()` — `packages/core-bindings/src/tiles/`.

#![allow(clippy::unused_unit)] // wasm_bindgen's generated glue trips this
// The nested `if let Some(_) = slot.as_mut()` + inner bounds-check / state-match
// pattern is the standard way to unpack a RefCell-guarded workspace in this file;
// collapsing it reads worse than the two-level nesting.
#![allow(clippy::collapsible_if)]

use std::cell::{Cell, RefCell};
use std::panic::{AssertUnwindSafe, catch_unwind};

use psyclone_core::document::{
    apply as apply_cmd, first_frac, AdjustmentParams, Document, Layer,
};
use psyclone_core::filters::build_lut;
use psyclone_core::paint::PaintWorkspace;
use psyclone_core::psy::{import_paint_workspace, package_paint_workspace};
use psyclone_core::tiles::TileStoreId;
use psyclone_protocol::{
    BatchAck, BoundaryClass, Command, CommandBatch, DocumentId, FracIndex, LayerId, LayerPosition,
    PROTOCOL_VERSION, PsyError, PsyErrorCode, PsyResult, Query, QueryResult, Ulid,
};
use serde::Serialize;
use wasm_bindgen::prelude::*;

// ---------------------------------------------------------------------------
// Instance state.
//
// A `thread_local!` rather than a `static mut`: the WASM instance is
// single-threaded per worker (03 §5.2), and this keeps the crate `unsafe`-free.
// ---------------------------------------------------------------------------

thread_local! {
    /// `03` §6.5's epoch. Bumped on every heap growth, never decremented.
    static MEMORY_EPOCH: RefCell<u32> = const { RefCell::new(0) };
    /// Outstanding tile leases. Growth is forbidden while this is non-zero.
    static OPEN_LEASES: RefCell<u32> = const { RefCell::new(0) };
    /// The scratch arena. Phase 0's stand-in for the tile cache: the only allocation
    /// large enough to move the linear memory, and therefore the only thing that can
    /// detach a JS view.
    static SCRATCH: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    /// `08` §B.4.5's session-cumulative boundary-crossing counter.
    ///
    /// The *per-frame* count that the budget is asserted against lives in the core's
    /// `FrameRecord` ring (`08` §B.4.1) and is written by the same [`counted`] /
    /// [`guarded`] wrappers; this one never resets, so the HUD can show a session total
    /// and `bench/boundary-crossing-census` has something to read at the end of a run.
    static CROSSINGS: RefCell<u32> = const { RefCell::new(0) };
    /// Live paint workspace (P2-24). Tile stores + open stroke — never in React state.
    static PAINT: RefCell<Option<PaintWorkspace>> = const { RefCell::new(None) };
    /// Live DocTree for layer structure commands (P1-37 apply path on wasm).
    static DOC: RefCell<Option<Document>> = const { RefCell::new(None) };
    /// Paint undo stack: packaged `.psy` bytes (depth + ~96 MiB byte cap).
    static PAINT_UNDO: RefCell<Vec<Vec<u8>>> = const { RefCell::new(Vec::new()) };
    /// Paint redo stack.
    static PAINT_REDO: RefCell<Vec<Vec<u8>>> = const { RefCell::new(Vec::new()) };
    /// Undo depth from prefs (`historyStates`); default 50.
    static PAINT_UNDO_MAX: Cell<usize> = const { Cell::new(50) };
}

const PAINT_UNDO_BYTES: usize = 96 * 1024 * 1024;

fn paint_undo_max() -> usize {
    PAINT_UNDO_MAX.with(|c| c.get()).clamp(5, 1000)
}

fn set_paint_undo_max(max: u32) {
    let m = (max as usize).clamp(5, 1000);
    PAINT_UNDO_MAX.with(|c| c.set(m));
    // Trim existing undo stack to the new depth (oldest first).
    PAINT_UNDO.with(|u| {
        let mut stack = u.borrow_mut();
        while stack.len() > m {
            stack.remove(0);
        }
    });
}

/// Snapshot paint host for Undo before a destructive op.
fn push_paint_undo(ws: &mut PaintWorkspace) {
    let Ok(bytes) = package_paint_workspace(ws) else {
        return;
    };
    let max = paint_undo_max();
    PAINT_UNDO.with(|u| {
        let mut stack = u.borrow_mut();
        stack.push(bytes);
        while stack.len() > max
            || stack.iter().map(Vec::len).sum::<usize>() > PAINT_UNDO_BYTES
        {
            if stack.is_empty() {
                break;
            }
            stack.remove(0);
        }
    });
    PAINT_REDO.with(|r| r.borrow_mut().clear());
}

/// Drop paint history when the document identity changes (open PSD / new / import).
/// Undoing across documents was restoring an old workspace and looked like
/// "re-open + all blends Normal".
fn clear_paint_history() {
    PAINT_UNDO.with(|u| u.borrow_mut().clear());
    PAINT_REDO.with(|r| r.borrow_mut().clear());
}

/// Replace the DocTree and insert the given layers bottom-first (paint order).
/// Avoids `RefCell` re-borrow: always builds the doc inside one `DOC.with`.
fn replace_document_with_layers(
    width: i32,
    height: i32,
    seq: u64,
    layer_ids: &[LayerId],
) -> PsyResult<()> {
    DOC.with(|d| {
        let mut slot = d.borrow_mut();
        let uid = Ulid::from_parts(1, u128::from(seq).saturating_add(1))?;
        let mut doc = Document::new(DocumentId(uid), width, height)?;
        let mut prev: Option<FracIndex> = None;
        for (i, lid) in layer_ids.iter().enumerate() {
            let frac = FracIndex::between(prev.as_ref(), None)?;
            let name = format!("Layer {}", i + 1);
            let store_id = TileStoreId(u32::try_from(i.saturating_add(1)).unwrap_or(1));
            let layer = Layer::pixel(
                *lid,
                LayerPosition::new(None, frac.clone()),
                name,
                store_id,
            );
            doc.layers.insert(layer)?;
            prev = Some(frac);
        }
        doc.rebuild_tree();
        *slot = Some(doc);
        Ok(())
    })
}

/// Ensure a DocTree exists and contains `layer` (idempotent insert).
fn ensure_doc_has_layer(width: i32, height: i32, layer: LayerId, name: &str) -> PsyResult<()> {
    DOC.with(|d| {
        let mut slot = d.borrow_mut();
        if slot.is_none() {
            let id = DocumentId(Ulid::from_parts(1, 1)?);
            *slot = Some(Document::new(id, width, height)?);
        }
        let doc = slot.as_mut().ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "document missing after ensure")
        })?;
        if doc.layers.handle_of(layer).is_some() {
            return Ok(());
        }
        // Append after existing roots by walking open end of frac space.
        let mut last: Option<FracIndex> = None;
        for h in doc.tree.roots.iter().copied() {
            if let Some(l) = doc.layers.get(h) {
                last = Some(l.position.frac.clone());
            }
        }
        let frac = match last.as_ref() {
            Some(prev) => FracIndex::between(Some(prev), None)?,
            None => first_frac()?,
        };
        let store_id = TileStoreId(u32::try_from(doc.layers.len().saturating_add(1)).unwrap_or(1));
        let node = Layer::pixel(layer, LayerPosition::new(None, frac), name, store_id);
        doc.layers.insert(node)?;
        doc.rebuild_tree();
        Ok(())
    })
}

/// Minimal base64 (RFC 4648) — no dep; ROI payloads stay coarse (Spine Rule 3).
fn b64_encode(bytes: &[u8]) -> String {
    const T: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = u32::from(chunk[0]);
        let b1 = chunk.get(1).copied().map_or(0u32, u32::from);
        let b2 = chunk.get(2).copied().map_or(0u32, u32::from);
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(T[((n >> 18) & 63) as usize] as char);
        out.push(T[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(T[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(T[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn b64_decode(s: &str) -> Result<Vec<u8>, PsyError> {
    fn val(c: u8) -> Option<u8> {
        match c {
            b'A'..=b'Z' => Some(c - b'A'),
            b'a'..=b'z' => Some(c - b'a' + 26),
            b'0'..=b'9' => Some(c - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = s
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if !clean.len().is_multiple_of(4) {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            "base64 length must be a multiple of 4",
        ));
    }
    let mut out = Vec::with_capacity(clean.len() / 4 * 3);
    for chunk in clean.chunks_exact(4) {
        let (a, b, c, d) = (chunk[0], chunk[1], chunk[2], chunk[3]);
        let av = val(a).ok_or_else(|| {
            PsyError::new(PsyErrorCode::InvalidDocument, "invalid base64")
        })?;
        let bv = val(b).ok_or_else(|| {
            PsyError::new(PsyErrorCode::InvalidDocument, "invalid base64")
        })?;
        let cv = if c == b'=' {
            0
        } else {
            val(c).ok_or_else(|| {
                PsyError::new(PsyErrorCode::InvalidDocument, "invalid base64")
            })?
        };
        let dv = if d == b'=' {
            0
        } else {
            val(d).ok_or_else(|| {
                PsyError::new(PsyErrorCode::InvalidDocument, "invalid base64")
            })?
        };
        let n = (u32::from(av) << 18)
            | (u32::from(bv) << 12)
            | (u32::from(cv) << 6)
            | u32::from(dv);
        out.push(((n >> 16) & 0xff) as u8);
        if c != b'=' {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if d != b'=' {
            out.push((n & 0xff) as u8);
        }
    }
    Ok(out)
}

fn ensure_paint(w: i32, h: i32) -> PsyResult<()> {
    PAINT.with(|p| {
        let mut slot = p.borrow_mut();
        match slot.as_ref() {
            Some(ws) if ws.width() == w && ws.height() == h => Ok(()),
            _ => {
                *slot = Some(PaintWorkspace::new(w, h, 128)?);
                Ok(())
            }
        }
    })
}

/// The wire form of `Result` (ADR-021 rule 3).
///
/// TypeScript consumes this as a discriminated union; `throw` is never control flow
/// across the boundary. See `packages/core-bindings/src/protocol/result.ts`.
#[derive(Serialize)]
#[serde(tag = "ok")]
enum WireResult<T> {
    #[serde(rename = "true")]
    Ok { value: T },
    #[serde(rename = "false")]
    Err { error: PsyError },
}

/// Serialise a `WireResult`. Infallible by construction — but `serde_json` is not, so
/// the fallback is a hand-rolled `Internal` envelope rather than an `unwrap()`.
fn encode<T: Serialize>(r: Result<T, PsyError>) -> String {
    let wire = match r {
        Ok(value) => WireResult::Ok { value },
        Err(error) => WireResult::Err { error },
    };
    serde_json::to_string(&wire).unwrap_or_else(|e| {
        format!(
            r#"{{"ok":"false","error":{{"code":"Internal","numericCode":{},"message":"failed to encode response: {}","userMessage":null,"retryable":false,"context":{{}},"commandIndex":null}}}}"#,
            PsyErrorCode::Internal.code(),
            e.to_string().replace('"', "'")
        )
    })
}

/// **`08` §B.4.5's counter increment**, applied to every crossing.
///
/// > "Every generated binding function is wrapped, at build time, in a counter increment
/// > for its boundary class, plus a byte count where a payload is passed."
///
/// Both wrappers in this crate call it and nothing else does. `crates/psyclone-protocol/
/// build.rs` scans this file for exactly these two call sites, so an export that skips
/// them is not merely uncounted — it fails `boundary_instrumentation`, by name.
///
/// `site` is `&'static str` rather than something derived at runtime because §B.4.5
/// wants the budget violation to *name the offending call site*, and because a string
/// literal costs nothing at the call.
fn count_crossing(_site: &'static str, bytes: usize) {
    CROSSINGS.with(|c| *c.borrow_mut() += 1);
    psyclone_core::perf::count_crossing(BoundaryClass::JsWasm, bytes);
}

/// **`08` §B.4.5** for an export that cannot fail and returns no wire result.
///
/// The counting half of [`guarded`] without the `catch_unwind`: a getter that reads one
/// `Copy` value has nothing to convert, and wrapping it in a `Result` envelope would
/// make the caller pay a JSON parse for a `u32`.
fn counted<T>(site: &'static str, f: impl FnOnce() -> T) -> T {
    count_crossing(site, 0);
    f()
}

/// **ADR-021 rule 1.** Run `f`, converting any panic into `PsyError::Internal` and
/// leaving instance state — critically, the tile store — intact.
///
/// Also **`08` §B.4.5**'s counter increment for the crossing (see [`count_crossing`]).
fn guarded<T: Serialize>(site: &'static str, f: impl FnOnce() -> Result<T, PsyError>) -> String {
    count_crossing(site, 0);
    match catch_unwind(AssertUnwindSafe(f)) {
        Ok(r) => encode(r),
        Err(payload) => {
            // The payload can contain user data (a path, a layer name), so it is not
            // put in `message` verbatim — only a correlation handle is (ADR-022).
            let backtrace_id = format!("{site}#{}", payload_discriminant(&payload));
            encode::<T>(Err(PsyError::internal_from_panic(backtrace_id, site)))
        }
    }
}

/// A cheap, stable-ish discriminator for a panic payload. Not a backtrace; a handle
/// that lets two reports of the same defect be recognised as the same defect.
fn payload_discriminant(payload: &Box<dyn std::any::Any + Send>) -> u32 {
    let s: &str = payload
        .downcast_ref::<&'static str>()
        .copied()
        .or_else(|| payload.downcast_ref::<String>().map(String::as_str))
        .unwrap_or("<opaque>");
    // FNV-1a. Deterministic across runs, which `Hash` with a random seed is not.
    s.bytes().fold(2_166_136_261_u32, |h, b| {
        (h ^ u32::from(b)).wrapping_mul(16_777_619)
    })
}

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

/// Called once by the loader. Installs the clock, the `tracing` bridge and the panic
/// hook that routes a panic into the structured log rather than an opaque `unreachable`.
#[wasm_bindgen(start)]
pub fn start() {
    // P0-20 / ADR-032 rule 8: the core reads no clock of its own, so the embedder gives
    // it one. `performance.now()` is monotonic and is the same clock the TypeScript
    // recorder and `performance.mark` use — which is what lets one merged timeline
    // (`03` §14.1) actually line up.
    psyclone_core::log::set_clock(perf_now_ms);
    psyclone_core::log::install();

    std::panic::set_hook(Box::new(|info| {
        // Deliberately not `console_error_panic_hook`: ADR-025 tier 4 forbids taking a
        // dependency for a twenty-line problem, and ADR-022 wants the record
        // structured. `guarded` is what actually converts this into a value.
        let msg = info.to_string();

        // **ADR-027 / `03` §6.6 item 1 — report BEFORE the trap.**
        //
        // On `wasm32-unknown-unknown` this hook is the last code that runs with the
        // instance intact: `panic!` lowers to an `unreachable` trap, linear memory is
        // left in an arbitrary state and `CoreClient` latches `Poisoned`, so **no later
        // call may touch this instance** — including a later drain of the log ring.
        // Everything the crash record needs has to cross the boundary here.
        //
        // The panic message is included deliberately. ADR-022's "no user content in
        // logs" governs routine logging; a panic payload is developer-authored text and
        // is the only thing that makes the record actionable, and ADR-022's bundle is
        // shown to the user in full before it is sent.
        psyclone_core::log::log(
            psyclone_core::log::LogRecord::new(
                psyclone_core::log::LogLevel::Error,
                psyclone_core::log::LogSource::Core,
                "core.panic",
                msg.clone(),
            )
            .with_field("poison", true)
            .with_field("crossings", CROSSINGS.with(|c| *c.borrow())),
        );
        report_log_batch(&psyclone_core::log::drain_json());
        report_panic(&msg);
    }));
}

#[wasm_bindgen]
unsafe extern "C" {
    /// The host's panic sink. Implemented in
    /// `packages/core-bindings/src/worker/documentWorker.ts`.
    #[wasm_bindgen(js_namespace = __psyclone, js_name = onCorePanic)]
    fn report_panic(message: &str);

    /// The host's log sink, taking a JSON array of `03` §14.1 `LogRecord`s.
    ///
    /// Used by the panic hook — the ordinary path is the host pulling with
    /// [`psy_log_drain`] on ADR-022's 250 ms timer, because a push per record would be
    /// per-object chatter across the boundary (Spine Rule 3).
    #[wasm_bindgen(js_namespace = __psyclone, js_name = onCoreLogBatch)]
    fn report_log_batch(records_json: &str);

    /// `performance.now()`, in milliseconds since app start. Monotonic.
    #[wasm_bindgen(js_namespace = performance, js_name = now)]
    fn perf_now_ms() -> f64;
}

// ---------------------------------------------------------------------------
// The Phase 0 vertical slice (09 §4 Phase 0 exit criterion 3)
// ---------------------------------------------------------------------------

/// The banner `09` §4's demo script points at: `core 0.1.0 (wasm32-unknown-unknown)`.
///
/// Returned as a bare string rather than a `WireResult` because it cannot fail and
/// because the loader needs something to show before the protocol handshake completes.
#[wasm_bindgen]
#[must_use]
pub fn psy_version_banner() -> String {
    counted("psy_version_banner", psyclone_core::version_banner)
}

/// `03` §6.7 — the version this build speaks, as `{"major":n,"minor":n}`.
#[wasm_bindgen]
#[must_use]
pub fn psy_protocol_version() -> String {
    guarded("psy_protocol_version", || Ok(PROTOCOL_VERSION))
}

/// Answer a [`Query`] (`03` §6.1: queries are separate, asynchronous and never mutate).
///
/// Takes and returns JSON. `03` §6.1's rule that the boundary is coarse means the cost
/// of a string encode per *batch* is irrelevant; it is per-*object* chatter that is
/// forbidden. When profiling says otherwise, the replacement is a binary codec behind
/// this same signature — not a finer-grained API.
#[wasm_bindgen]
#[must_use]
pub fn psy_query(request_json: &str) -> String {
    guarded("psy_query", || {
        let q: Query = serde_json::from_str(request_json).map_err(|e| {
            PsyError::new(PsyErrorCode::ProtocolMismatch, "could not decode Query")
                .with_context("detail", e.to_string())
        })?;
        match q {
            Query::Version => Ok(QueryResult::Version {
                core_version: psyclone_core::version().to_owned(),
                target: psyclone_core::target().to_owned(),
                protocol: PROTOCOL_VERSION,
            }),
            Query::FlattenRgba { roi } => PAINT.with(|p| {
                let mut slot = p.borrow_mut();
                let ws = slot.as_mut().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "FlattenRgba: no paint workspace — open/create a document first",
                    )
                })?;
                let rgba = ws.flatten_rgba(roi)?;
                Ok(QueryResult::FlattenRgba {
                    width: roi.width,
                    height: roi.height,
                    revision: ws.revision(),
                    rgba_b64: b64_encode(&rgba),
                })
            }),
            Query::ExportPsy => PAINT.with(|p| {
                let mut slot = p.borrow_mut();
                let ws = slot.as_mut().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "ExportPsy: no paint workspace",
                    )
                })?;
                let zip = package_paint_workspace(ws)?;
                let byte_len = zip.len() as u64;
                Ok(QueryResult::ExportPsy {
                    psy_b64: b64_encode(&zip),
                    byte_len,
                })
            }),
            Query::WorkspaceInfo => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "WorkspaceInfo: no paint workspace",
                    )
                })?;
                Ok(QueryResult::WorkspaceInfo {
                    width: ws.width(),
                    height: ws.height(),
                    revision: ws.revision(),
                    layer_ids: ws
                        .layer_order()
                        .iter()
                        .map(|id| id.0.to_string())
                        .collect(),
                    invert: ws.invert_active(),
                    dirty: ws.last_dirty(),
                    style_expand_pad: ws.max_style_write_expand(),
                })
            }),
            Query::LayerThumb { layer, max_edge } => PAINT.with(|p| {
                let mut slot = p.borrow_mut();
                let ws = slot.as_mut().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerThumb: no paint workspace",
                    )
                })?;
                let (width, height, rgba) = ws.layer_thumb(layer, max_edge)?;
                Ok(QueryResult::LayerThumb {
                    width,
                    height,
                    rgba_b64: b64_encode(&rgba),
                })
            }),
            Query::LayerContentBounds { layer } => PAINT.with(|p| {
                let mut slot = p.borrow_mut();
                let ws = slot.as_mut().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerContentBounds: no paint workspace",
                    )
                })?;
                let bounds = ws.layer_content_bounds(layer)?;
                Ok(QueryResult::LayerContentBounds {
                    has: bounds.is_some(),
                    bounds,
                })
            }),
            Query::LayerRgba { layer, tight } => PAINT.with(|p| {
                let mut slot = p.borrow_mut();
                let ws = slot.as_mut().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerRgba: no paint workspace — open/create a document first",
                    )
                })?;
                let (left, top, width, height, rgba) = ws.export_layer_rgba(layer, tight)?;
                let opacity = ws.layer_opacity(layer);
                let blend = ws.layer_blend(layer);
                let visible = ws.layer_visible(layer);
                let clipping = ws.layer_clipping(layer);
                let blend_mode = String::from_utf8_lossy(&blend.0).into_owned();
                Ok(QueryResult::LayerRgba {
                    left,
                    top,
                    width,
                    height,
                    revision: ws.revision(),
                    opacity,
                    blend_mode,
                    visible,
                    clipping,
                    rgba_b64: b64_encode(&rgba),
                })
            }),
            Query::LayerMask { layer, tight } => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerMask: no paint workspace",
                    )
                })?;
                let meta = ws.layer_mask_meta(layer);
                match ws.export_layer_mask(layer, tight)? {
                    None => Ok(QueryResult::LayerMask {
                        has: false,
                        left: 0,
                        top: 0,
                        width: 0,
                        height: 0,
                        a8_b64: String::new(),
                        density: meta.density,
                        feather: meta.feather,
                    }),
                    Some((left, top, width, height, a8)) => Ok(QueryResult::LayerMask {
                        has: true,
                        left,
                        top,
                        width,
                        height,
                        a8_b64: b64_encode(&a8),
                        density: meta.density,
                        feather: meta.feather,
                    }),
                }
            }),
            Query::ExtraChannel { id } => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "ExtraChannel: no paint workspace",
                    )
                })?;
                match ws.export_extra_channel(id.as_str()) {
                    None => Ok(QueryResult::ExtraChannel {
                        has: false,
                        name: String::new(),
                        channel_kind: String::new(),
                        solidity: 0,
                        color_r: 0,
                        color_g: 0,
                        color_b: 0,
                        width: 0,
                        height: 0,
                        a8_b64: String::new(),
                    }),
                    Some((name, channel_kind, solidity, color, a8)) => {
                        Ok(QueryResult::ExtraChannel {
                            has: true,
                            name,
                            channel_kind,
                            solidity,
                            color_r: color[0],
                            color_g: color[1],
                            color_b: color[2],
                            width: ws.width(),
                            height: ws.height(),
                            a8_b64: b64_encode(&a8),
                        })
                    }
                }
            }),
            Query::ExtraChannelList => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "ExtraChannelList: no paint workspace",
                    )
                })?;
                let list = ws.list_extra_channels();
                let mut ids = Vec::with_capacity(list.len());
                let mut names = Vec::with_capacity(list.len());
                let mut channel_kinds = Vec::with_capacity(list.len());
                let mut solidities = Vec::with_capacity(list.len());
                let mut color_rs = Vec::with_capacity(list.len());
                let mut color_gs = Vec::with_capacity(list.len());
                let mut color_bs = Vec::with_capacity(list.len());
                for (id, name, kind, sol, color) in list {
                    ids.push(id);
                    names.push(name);
                    channel_kinds.push(kind);
                    solidities.push(sol);
                    color_rs.push(color[0]);
                    color_gs.push(color[1]);
                    color_bs.push(color[2]);
                }
                Ok(QueryResult::ExtraChannelList {
                    ids,
                    names,
                    channel_kinds,
                    solidities,
                    color_rs,
                    color_gs,
                    color_bs,
                })
            }),
            Query::LayerStyleJson { layer } => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerStyleJson: no paint workspace",
                    )
                })?;
                // styles map is private — export via workspace method
                let json = ws.export_layer_style_json(layer);
                Ok(QueryResult::LayerStyleJson {
                    has: json.is_some(),
                    json: json.unwrap_or_default(),
                })
            }),
            Query::LayerVectorPath { layer } => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "LayerVectorPath: no paint workspace",
                    )
                })?;
                match ws.layer_vector_path_coords(layer) {
                    Some(coords) => Ok(QueryResult::LayerVectorPath {
                        has: true,
                        coords,
                    }),
                    None => Ok(QueryResult::LayerVectorPath {
                        has: false,
                        coords: Vec::new(),
                    }),
                }
            }),
            Query::SelectionBounds => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "SelectionBounds: no paint workspace",
                    )
                })?;
                Ok(QueryResult::SelectionBounds {
                    has: ws.has_selection(),
                    bounds: ws.selection_bounds(),
                })
            }),
            Query::SelectionContour => PAINT.with(|p| {
                let slot = p.borrow();
                let ws = slot.as_ref().ok_or_else(|| {
                    PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "SelectionContour: no paint workspace",
                    )
                })?;
                let (segments, empty_warning) = ws.selection_contour();
                Ok(QueryResult::SelectionContour {
                    segments,
                    empty_warning,
                })
            }),
            Query::PaintUndoInfo => {
                let undo_depth = PAINT_UNDO.with(|u| u.borrow().len());
                let redo_depth = PAINT_REDO.with(|r| r.borrow().len());
                let undo_bytes = PAINT_UNDO.with(|u| {
                    u.borrow().iter().map(Vec::len).sum::<usize>() as u64
                });
                let max_depth = paint_undo_max() as u32;
                Ok(QueryResult::PaintUndoInfo {
                    undo_depth: undo_depth as u32,
                    redo_depth: redo_depth as u32,
                    max_depth,
                    undo_bytes,
                })
            }
            // `Query` is #[non_exhaustive]; a future minor may add kinds this build
            // does not know (03 §6.7). That is an error value, not a panic.
            #[allow(unreachable_patterns)]
            _ => Err(PsyError::new(
                PsyErrorCode::UnsupportedFeature,
                "query kind not supported by this core build",
            )),
        }
    })
}

/// Apply a [`CommandBatch`] (`03` §6.3). All of it or none of it.
#[wasm_bindgen]
#[must_use]
pub fn psy_submit(batch_json: &str) -> String {
    guarded("psy_submit", || {
        let batch: CommandBatch = serde_json::from_str(batch_json).map_err(|e| {
            PsyError::new(
                PsyErrorCode::ProtocolMismatch,
                "could not decode CommandBatch",
            )
            .with_context("detail", e.to_string())
        })?;
        if batch.commands.is_empty() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "a CommandBatch must be non-empty (03 §6.3)",
            ));
        }
        // Default canvas when the first stroke arrives without an explicit open.
        // Shell mirror often starts at 800×600; callers may re-ensure via size later.
        // Only create the default when no workspace exists. `ensure_paint` replaces a
        // workspace whose size differs, so calling it on every batch threw away any
        // document that was not 800×600 (opened PSDs lost their canvas size, and the
        // next command re-created an empty 800×600 workspace).
        let missing = PAINT.with(|p| p.borrow().is_none());
        if missing {
            let _ = ensure_paint(800, 600);
        }

        let mut revision = batch.seq;
        // One undo snapshot per batch for multi-dab clone/smudge flushes and for
        // multi-step reorders (Bring to Front / Send to Back send one batch with
        // several `ReorderPaintLayer` commands so a single Undo reverts the move).
        let snap_once_per_batch = batch.commands.iter().any(|c| {
            matches!(
                c,
                Command::CloneStampDab { .. }
                    | Command::SpotHealDab { .. }
                    | Command::HealDab { .. }
                    | Command::RedEyeDab { .. }
                    | Command::BackgroundEraserDab { .. }
                    | Command::SmudgeSegment { .. }
                    | Command::ReorderPaintLayer { .. }
            )
        });
        if snap_once_per_batch {
            PAINT.with(|p| {
                if let Some(ws) = p.borrow_mut().as_mut() {
                    push_paint_undo(ws);
                }
            });
        }
        for (index, command) in batch.commands.iter().enumerate() {
            let cmd_err = |e: PsyError| {
                e.with_command_index(u32::try_from(index).unwrap_or(u32::MAX))
            };
            match command {
                Command::Ping { .. } => {}
                Command::BeginStroke {
                    layer,
                    brush,
                    seed,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if slot.is_none() {
                            *slot = Some(
                                PaintWorkspace::new(800, 600, 128).map_err(|e| {
                                    cmd_err(e)
                                })?,
                            );
                        }
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::Internal,
                                "paint workspace missing after ensure",
                            ))
                        })?;
                        // Capture pre-stroke workspace for Undo (one entry per stroke).
                        push_paint_undo(ws);
                        // First layer gets a white background fill; subsequent are transparent.
                        let is_first = ws.revision() == 0;
                        ws.ensure_layer(*layer, is_first).map_err(cmd_err)?;
                        ws.begin_stroke(*layer, brush.clone(), *seed)
                            .map_err(cmd_err)
                    })?;
                }
                Command::StrokeSamples { samples } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "StrokeSamples with no workspace",
                            ))
                        })?;
                        ws.stroke_samples(samples).map_err(cmd_err)?;
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::EndStroke => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "EndStroke with no workspace",
                            ))
                        })?;
                        ws.end_stroke().map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ResetPaintWorkspace { width, height } => {
                    // New document / PSD open — never undo into the previous file.
                    clear_paint_history();
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        match slot.as_mut() {
                            Some(ws) => ws.reset(*width, *height).map_err(cmd_err)?,
                            None => {
                                *slot = Some(
                                    PaintWorkspace::new(*width, *height, 128)
                                        .map_err(cmd_err)?,
                                );
                            }
                        }
                        if let Some(ws) = slot.as_ref() {
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                    // Empty DocTree matching canvas size (layers arrive via Ensure/Add).
                    replace_document_with_layers(*width, *height, batch.seq, &[])
                        .map_err(cmd_err)?;
                }
                Command::LoadLayerPixels {
                    layer,
                    x,
                    y,
                    width,
                    height,
                    rgba_b64,
                    source_over,
                } => {
                    let rgba = b64_decode(rgba_b64).map_err(cmd_err)?;
                    let (cw, ch) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if slot.is_none() {
                            // Infer canvas from load origin+size when no reset yet.
                            let w = (*x).saturating_add(*width).max(1);
                            let h = (*y).saturating_add(*height).max(1);
                            *slot = Some(
                                PaintWorkspace::new(w, h, 128).map_err(cmd_err)?,
                            );
                        }
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::Internal,
                                "paint workspace missing for LoadLayerPixels",
                            ))
                        })?;
                        ws.load_layer_rgba_ex(
                            *layer,
                            *x,
                            *y,
                            *width,
                            *height,
                            &rgba,
                            *source_over,
                        )
                        .map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32), PsyError>((ws.width(), ws.height()))
                    })?;
                    ensure_doc_has_layer(cw, ch, *layer, "Layer").map_err(cmd_err)?;
                }
                Command::EnsurePaintLayer { layer, fill_white } => {
                    let (cw, ch) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if slot.is_none() {
                            *slot = Some(
                                PaintWorkspace::new(800, 600, 128).map_err(cmd_err)?,
                            );
                        }
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::Internal,
                                "paint workspace missing for EnsurePaintLayer",
                            ))
                        })?;
                        // Skip the snapshot when the layer already exists — otherwise
                        // every idempotent Ensure (on brush start, on open restore,
                        // on actions replay) would pollute the undo stack with no-ops.
                        if !ws.has_layer(*layer) {
                            push_paint_undo(ws);
                        }
                        ws.ensure_layer(*layer, *fill_white).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32), PsyError>((ws.width(), ws.height()))
                    })?;
                    ensure_doc_has_layer(cw, ch, *layer, "Layer").map_err(cmd_err)?;
                }
                Command::RemovePaintLayer { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            if ws.has_layer(*layer) {
                                push_paint_undo(ws);
                            }
                            ws.remove_layer(*layer);
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if let Some(doc) = slot.as_mut() {
                            if doc.layers.handle_of(*layer).is_some() {
                                let _ = doc.layers.remove(*layer);
                                doc.rebuild_tree();
                            }
                        }
                    });
                }
                Command::SetDisplayInvert { enabled } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            if *enabled {
                                ws.set_display_lut(Some(build_lut(&AdjustmentParams::Invert)));
                            } else {
                                ws.set_display_lut(None);
                            }
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetDisplayLut { kind, param } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_display_lut_kind(kind, *param).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::TranslatePaintLayer { layer, dx, dy } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.translate_layer(*layer, *dx, *dy).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::TransformPaintLayer {
                    layer,
                    x,
                    y,
                    width,
                    height,
                    rotation_deg,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.transform_layer_affine(
                                *layer,
                                *x,
                                *y,
                                *width,
                                *height,
                                *rotation_deg,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::WorkPathBoolean {
                    other_coords,
                    other_closed,
                    boolean_op,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.work_path_boolean(other_coords, *other_closed, boolean_op)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetPaintLayerStyle {
                    layer,
                    effect,
                    enabled,
                    merge,
                    distance,
                    size,
                    opacity,
                    color_r,
                    color_g,
                    color_b,
                    pattern_id,
                    spread,
                    choke,
                    noise,
                    angle_deg,
                    use_global_light,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            // Snapshot for Undo — Layer Style is structural to the
                            // user and must round-trip through Edit ▸ Undo (item 2).
                            push_paint_undo(ws);
                            let color = match (*color_r, *color_g, *color_b) {
                                (Some(r), Some(g), Some(b)) => Some([r, g, b]),
                                _ => None,
                            };
                            ws.set_layer_style_preset_params(
                                *layer,
                                effect,
                                *enabled,
                                *distance,
                                *size,
                                *opacity,
                                color,
                                *merge,
                                pattern_id.as_deref(),
                                *spread,
                                *choke,
                                *noise,
                                *angle_deg,
                                *use_global_light,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetGlobalLight {
                    angle_deg,
                    altitude_deg,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_global_light(*angle_deg, *altitude_deg);
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ApplyPaintFilter {
                    layer,
                    filter,
                    param,
                    extra_json,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.apply_filter_ex(
                                *layer,
                                filter,
                                *param,
                                extra_json.as_deref(),
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FillPaintLayer { layer, r, g, b, a } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if slot.is_none() {
                            *slot = Some(
                                PaintWorkspace::new(800, 600, 128).map_err(cmd_err)?,
                            );
                        }
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::Internal,
                                "paint workspace missing for FillPaintLayer",
                            ))
                        })?;
                        push_paint_undo(ws);
                        // Respect selection mask when present (**P2-14**).
                        ws.fill_layer_masked(*layer, *r, *g, *b, *a)
                            .map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FloodFillPaint {
                    layer,
                    x,
                    y,
                    r,
                    g,
                    b,
                    a,
                    tolerance,
                    contiguous,
                    sample_all_layers,
                    sample_size,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "FloodFillPaint: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.flood_fill(
                            *layer,
                            *x,
                            *y,
                            *r,
                            *g,
                            *b,
                            *a,
                            *tolerance,
                            *contiguous,
                            *sample_all_layers,
                            *sample_size,
                        )
                        .map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::DuplicatePaintLayer { source, dest } => {
                    let (cw, ch) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "DuplicatePaintLayer: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.duplicate_layer(*source, *dest).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32), PsyError>((ws.width(), ws.height()))
                    })?;
                    ensure_doc_has_layer(cw, ch, *dest, "Layer copy").map_err(cmd_err)?;
                }
                Command::CropPaintWorkspace {
                    x,
                    y,
                    width,
                    height,
                } => {
                    let (cw, ch, order) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "CropPaintWorkspace: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.crop_to_rect(*x, *y, *width, *height).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32, Vec<_>), PsyError>((
                            ws.width(),
                            ws.height(),
                            ws.layer_order().to_vec(),
                        ))
                    })?;
                    replace_document_with_layers(cw, ch, batch.seq, &order).map_err(cmd_err)?;
                }
                Command::SetSelectionRect {
                    x,
                    y,
                    width,
                    height,
                    mode,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_selection_rect(*x, *y, *width, *height, mode)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ClearSelection => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.clear_selection();
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::MagicWandSelect {
                    layer,
                    x,
                    y,
                    tolerance,
                    contiguous,
                    mode,
                    sample_all_layers,
                    anti_alias,
                    sample_size,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "MagicWandSelect: no paint workspace",
                            ))
                        })?;
                        ws.magic_wand(
                            *layer,
                            *x,
                            *y,
                            *tolerance,
                            *contiguous,
                            mode,
                            *sample_all_layers,
                            *anti_alias,
                            *sample_size,
                        )
                        .map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::MergePaintDown { upper } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "MergePaintDown: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.merge_down(*upper).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FlattenPaintVisible { dest } => {
                    let (cw, ch, order) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "FlattenPaintVisible: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.flatten_visible_to(*dest).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32, Vec<_>), PsyError>((
                            ws.width(),
                            ws.height(),
                            ws.layer_order().to_vec(),
                        ))
                    })?;
                    replace_document_with_layers(cw, ch, batch.seq, &order).map_err(cmd_err)?;
                }
                Command::UndoPaint => {
                    let snap = PAINT_UNDO.with(|u| u.borrow_mut().pop());
                    let Some(bytes) = snap else {
                        return Err(cmd_err(PsyError::new(
                            PsyErrorCode::InvalidDocument,
                            "UndoPaint: empty stack",
                        )));
                    };
                    // Paint-host pixels only — do **not** rebuild DocTree via
                    // replace_document_with_layers (that forced all blends to
                    // Normal and generic names). UI mirror is not rewritten either.
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            if let Ok(cur) = package_paint_workspace(ws) {
                                PAINT_REDO.with(|r| r.borrow_mut().push(cur));
                            }
                        }
                        let ws = import_paint_workspace(&bytes).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        *slot = Some(ws);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RedoPaint => {
                    let snap = PAINT_REDO.with(|r| r.borrow_mut().pop());
                    let Some(bytes) = snap else {
                        return Err(cmd_err(PsyError::new(
                            PsyErrorCode::InvalidDocument,
                            "RedoPaint: empty stack",
                        )));
                    };
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            if let Ok(cur) = package_paint_workspace(ws) {
                                PAINT_UNDO.with(|u| u.borrow_mut().push(cur));
                            }
                        }
                        let ws = import_paint_workspace(&bytes).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        *slot = Some(ws);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ConvertPaintBitDepth { bits } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "ConvertPaintBitDepth: no paint workspace",
                            ))
                        })?;
                        let depth = match *bits {
                            8 => psyclone_core::tiles::BitDepth::U8,
                            16 => psyclone_core::tiles::BitDepth::U16,
                            32 => psyclone_core::tiles::BitDepth::F32,
                            _ => {
                                return Err(cmd_err(PsyError::new(
                                    PsyErrorCode::UnsupportedFeature,
                                    "ConvertPaintBitDepth: only 8, 16, or 32",
                                )));
                            }
                        };
                        push_paint_undo(ws);
                        ws.convert_working_depth(depth).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetPaintUndoMax { max } => {
                    set_paint_undo_max(*max);
                    revision = batch.seq;
                }
                Command::SetSelectionEllipse {
                    x,
                    y,
                    width,
                    height,
                    mode,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_selection_ellipse(*x, *y, *width, *height, mode)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetSelectionPolygon { coords, mode } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_selection_polygon(coords, mode).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ModifySelection {
                    mode,
                    param,
                    at_canvas_bounds,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.modify_selection_ex(mode, *param, *at_canvas_bounds)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SelectLayerTransparency { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.select_layer_transparency(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ColourRangeSelect {
                    layer,
                    r,
                    g,
                    b,
                    fuzziness,
                    extra_rgb,
                    invert,
                    preset,
                    sample_xy,
                    localized_range,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.colour_range_select(
                                *layer,
                                *r,
                                *g,
                                *b,
                                *fuzziness,
                                extra_rgb,
                                *invert,
                                preset,
                                sample_xy,
                                *localized_range,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::QuickSelect {
                    layer,
                    x,
                    y,
                    fuzziness,
                    radius,
                    mode,
                    sample_all_layers,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.quick_select(
                                *layer,
                                *x,
                                *y,
                                *fuzziness,
                                *radius,
                                mode,
                                *sample_all_layers,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ApplyGradientPaint {
                    layer,
                    x0,
                    y0,
                    x1,
                    y1,
                    c0,
                    c1,
                    radial,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.apply_gradient(*layer, *x0, *y0, *x1, *y1, *c0, *c1, *radial)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FlipPaintWorkspace {
                    horizontal,
                    vertical,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.flip(*horizontal, *vertical).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RotatePaintWorkspace { quarters } => {
                    let (cw, ch, order) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "RotatePaintWorkspace: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.rotate_90(*quarters).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32, Vec<_>), PsyError>((
                            ws.width(),
                            ws.height(),
                            ws.layer_order().to_vec(),
                        ))
                    })?;
                    replace_document_with_layers(cw, ch, batch.seq, &order).map_err(cmd_err)?;
                }
                Command::ResizePaintWorkspace {
                    width,
                    height,
                    mode,
                } => {
                    let (cw, ch, order) = PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        let ws = slot.as_mut().ok_or_else(|| {
                            cmd_err(PsyError::new(
                                PsyErrorCode::InvalidDocument,
                                "ResizePaintWorkspace: no paint workspace",
                            ))
                        })?;
                        push_paint_undo(ws);
                        ws.resize(*width, *height, mode).map_err(cmd_err)?;
                        revision = ws.revision().max(batch.seq);
                        Ok::<(i32, i32, Vec<_>), PsyError>((
                            ws.width(),
                            ws.height(),
                            ws.layer_order().to_vec(),
                        ))
                    })?;
                    replace_document_with_layers(cw, ch, batch.seq, &order).map_err(cmd_err)?;
                }
                Command::DodgeBurnPaint {
                    layer,
                    burn,
                    amount,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.dodge_burn(*layer, *burn, *amount).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::CloneStampDab {
                    layer,
                    dx,
                    dy,
                    sx,
                    sy,
                    radius,
                    hardness,
                    flow,
                    sample_all_layers,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.clone_stamp_dab(
                                *layer,
                                *dx,
                                *dy,
                                *sx,
                                *sy,
                                *radius,
                                *hardness,
                                *flow,
                                *sample_all_layers,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SpotHealDab {
                    layer,
                    x,
                    y,
                    radius,
                    create_texture,
                    diffusion,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.spot_heal_dab(
                                *layer,
                                *x,
                                *y,
                                *radius,
                                *create_texture,
                                *diffusion,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::HealDab {
                    layer,
                    dx,
                    dy,
                    sx,
                    sy,
                    radius,
                    sample_all_layers,
                    diffusion,
                    use_pattern,
                    pattern_id,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.heal_dab(
                                *layer,
                                *dx,
                                *dy,
                                *sx,
                                *sy,
                                *radius,
                                *sample_all_layers,
                                *diffusion,
                                *use_pattern,
                                pattern_id.as_str(),
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RedEyeDab {
                    layer,
                    x,
                    y,
                    radius,
                    strength,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.red_eye_dab(*layer, *x, *y, *radius, *strength)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::PatchSelection {
                    layer,
                    off_x,
                    off_y,
                    feather,
                    heal,
                    sample_all_layers,
                    destination,
                    diffusion,
                    transparent,
                    use_pattern,
                    pattern_id,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.patch_selection(
                                *layer,
                                *off_x,
                                *off_y,
                                *feather,
                                *heal,
                                *sample_all_layers,
                                *destination,
                                *diffusion,
                                *transparent,
                                *use_pattern,
                                pattern_id.as_str(),
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SnapshotSmartSource { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.snapshot_smart_source(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RestoreSmartSource { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.restore_smart_source(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ClearSmartSource { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.clear_smart_source(*layer);
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ReevalSmartFilters {
                    layer,
                    filters,
                    params,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            let pairs: Vec<(String, f32)> = filters
                                .iter()
                                .enumerate()
                                .map(|(i, name)| {
                                    let p = params.get(i).copied().unwrap_or(1.0);
                                    (name.clone(), p)
                                })
                                .collect();
                            ws.reeval_smart_filters(*layer, &pairs).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetSmartFilterMaskFromSelection { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_smart_filter_mask_from_selection(*layer)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ClearSmartFilterMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.clear_smart_filter_mask(*layer);
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetSmartPlacement {
                    layer,
                    x,
                    y,
                    width,
                    height,
                    rotation_deg,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_smart_placement(
                                *layer,
                                *x,
                                *y,
                                *width,
                                *height,
                                *rotation_deg,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::BackgroundEraserDab {
                    layer,
                    x,
                    y,
                    radius,
                    tolerance,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.background_eraser_dab(*layer, *x, *y, *radius, *tolerance)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SmudgeSegment {
                    layer,
                    x0,
                    y0,
                    x1,
                    y1,
                    radius,
                    strength,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.smudge_segment(*layer, *x0, *y0, *x1, *y1, *radius, *strength)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ReorderPaintLayer { layer, toward_top } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            // No per-command snapshot — a multi-step Bring to Front
                            // batches several ReorderPaintLayer commands and the
                            // batch-level pre-snap (below) captures just one entry.
                            ws.reorder_layer(*layer, *toward_top).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ImportPsy { psy_b64 } => {
                    clear_paint_history();
                    let zip = b64_decode(psy_b64).map_err(cmd_err)?;
                    let ws = import_paint_workspace(&zip).map_err(cmd_err)?;
                    let order = ws.layer_order().to_vec();
                    let w = ws.width();
                    let h = ws.height();
                    revision = ws.revision().max(batch.seq);
                    PAINT.with(|p| {
                        *p.borrow_mut() = Some(ws);
                    });
                    // DocTree mirrors paint layer ids so SetVisible/Name/etc. can apply.
                    replace_document_with_layers(w, h, batch.seq, &order).map_err(cmd_err)?;
                }
                Command::SelectionToLayerMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.selection_to_layer_mask(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SelectLayerChannel {
                    layer,
                    channel,
                    invert,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.select_layer_channel_ex(*layer, *channel, *invert)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::UpsertExtraChannel {
                    id,
                    name,
                    kind,
                    solidity,
                    color_r,
                    color_g,
                    color_b,
                    color_a,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.upsert_extra_channel(
                                id,
                                name,
                                kind,
                                *solidity,
                                [*color_r, *color_g, *color_b, *color_a],
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::DeleteExtraChannel { id } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.delete_extra_channel(id).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SelectionToExtraChannel { id, name, kind } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.selection_to_extra_channel(id, name, kind)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ExtraChannelToSelection { id, invert } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.extra_channel_to_selection(id, *invert)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetExtraChannelSolidity { id, solidity } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_extra_channel_solidity(id, *solidity)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::PaintExtraChannelDab {
                    id,
                    x,
                    y,
                    radius,
                    value,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.paint_extra_channel_dab(id, *x, *y, *radius, *value)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::LoadExtraChannelA8 { id, a8_b64 } => {
                    let a8 = b64_decode(a8_b64).map_err(cmd_err)?;
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_extra_channel_a8(id, &a8).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::DefinePaintPattern {
                    pattern_id,
                    name,
                    width,
                    height,
                    rgba_b64,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            let bytes = b64_decode(rgba_b64).map_err(cmd_err)?;
                            ws.define_pattern_rgba(pattern_id, name, *width, *height, &bytes)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FillPaintPattern {
                    layer,
                    pattern_id,
                    x,
                    y,
                    width,
                    height,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.fill_layer_pattern(*layer, pattern_id, *x, *y, *width, *height)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::FadeLastOp { amount } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.fade_last_op(*amount).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::WorkPathToLayerMask { layer, soft } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.work_path_to_layer_mask(*layer, *soft)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RerasterizeVectorMask { layer, soft } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.reraasterize_vector_mask(*layer, *soft)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ClearLayerMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.clear_layer_mask(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::LoadLayerMask { layer, a8_b64 } => {
                    let a8 = b64_decode(a8_b64).map_err(cmd_err)?;
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_layer_mask_a8(*layer, &a8).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::RevealAllLayerMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.reveal_all_layer_mask(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::HideAllLayerMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.hide_all_layer_mask(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ApplyLayerMask { layer } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.apply_layer_mask(*layer).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::PaintLayerMaskDab {
                    layer,
                    x,
                    y,
                    radius,
                    value,
                    hardness,
                    flow,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            // Dabs are frequent — undo only once per stroke from shell.
                            ws.paint_layer_mask_dab(
                                *layer, *x, *y, *radius, *value, *hardness, *flow,
                            )
                            .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetLayerMaskParams {
                    layer,
                    density,
                    feather,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.set_layer_mask_params(*layer, *density, *feather)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::ImportLayerStyle { layer, json } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            push_paint_undo(ws);
                            ws.import_layer_style_json(*layer, json)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SelectionToWorkPath => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.selection_to_work_path().map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::WorkPathToSelection { soft } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.work_path_to_selection(*soft).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetWorkPathRect {
                    x,
                    y,
                    width,
                    height,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_work_path_rect(*x, *y, *width, *height)
                                .map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                Command::SetWorkPathPolyline { coords, closed } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            ws.set_work_path_polyline(coords, *closed).map_err(cmd_err)?;
                            revision = ws.revision().max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                // DocTree: apply through P1-37 `apply` + keep paint stores in sync.
                Command::AddLayer { id, .. } => {
                    // Inline ensure — never call ensure_document while DOC is borrowed.
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if slot.is_none() {
                            let uid =
                                Ulid::from_parts(1, u128::from(batch.seq)).map_err(cmd_err)?;
                            *slot = Some(
                                Document::new(DocumentId(uid), 800, 600).map_err(cmd_err)?,
                            );
                        }
                        if let Some(doc) = slot.as_mut() {
                            apply_cmd(doc, command).map_err(cmd_err)?;
                            revision = doc.revision.max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            let _ = ws.ensure_layer(*id, false);
                        }
                    });
                }
                Command::RemoveLayers { layers } => {
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if let Some(doc) = slot.as_mut() {
                            apply_cmd(doc, command).map_err(cmd_err)?;
                            revision = doc.revision.max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            for id in layers {
                                ws.remove_layer(*id);
                            }
                        }
                    });
                }
                Command::SetLayerVisible { layers, visible } => {
                    // Paint host first — present path; DocTree apply is best-effort
                    // (may fail if structure not fully mirrored after PSD open).
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            for id in layers {
                                ws.set_layer_visible(*id, *visible);
                            }
                            revision = ws.revision().max(batch.seq);
                        }
                    });
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if let Some(doc) = slot.as_mut() {
                            let _ = apply_cmd(doc, command);
                            revision = doc.revision.max(revision);
                        }
                    });
                }
                Command::SetLayerBlend {
                    layer,
                    opacity,
                    fill_opacity,
                    blend_mode,
                    clipping,
                } => {
                    PAINT.with(|p| {
                        let mut slot = p.borrow_mut();
                        if let Some(ws) = slot.as_mut() {
                            let mode = blend_mode.as_ref().and_then(|s| {
                                let b = s.as_bytes();
                                if b.len() == 4 {
                                    let mut k = [0u8; 4];
                                    k.copy_from_slice(b);
                                    Some(psyclone_core::document::BlendMode::from_bytes(k))
                                } else {
                                    None
                                }
                            });
                            ws.set_layer_blend_params_full(
                                *layer,
                                *opacity,
                                *fill_opacity,
                                mode,
                            );
                            if let Some(c) = clipping {
                                ws.set_layer_clipping(*layer, *c);
                            }
                            revision = ws.revision().max(batch.seq);
                        }
                    });
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if let Some(doc) = slot.as_mut() {
                            let _ = apply_cmd(doc, command);
                            revision = doc.revision.max(revision);
                        }
                    });
                }
                Command::ReorderLayers { .. } | Command::SetLayerName { .. } => {
                    DOC.with(|d| {
                        let mut slot = d.borrow_mut();
                        if let Some(doc) = slot.as_mut() {
                            apply_cmd(doc, command).map_err(cmd_err)?;
                            revision = doc.revision.max(batch.seq);
                        }
                        Ok::<(), PsyError>(())
                    })?;
                }
                // Same reasoning as above: an unknown command from a newer UI is a
                // negotiated failure, not a crash.
                #[allow(unreachable_patterns)]
                _ => {
                    return Err(PsyError::new(
                        PsyErrorCode::UnsupportedFeature,
                        "command not supported by this core build",
                    )
                    .with_command_index(u32::try_from(index).unwrap_or(u32::MAX)));
                }
            }
        }
        Ok(BatchAck {
            batch_id: batch.batch_id,
            ok: true,
            revision,
            entry_id: None,
            error: None,
            elapsed_ms: 0.0,
        })
    })
}

/// Resize / (re)create the paint workspace to match the shell document.
#[wasm_bindgen]
#[must_use]
pub fn psy_paint_ensure(width: u32, height: u32) -> String {
    guarded("psy_paint_ensure", || {
        ensure_paint(width as i32, height as i32)?;
        Ok(true)
    })
}

/// Play a recorded Action JSON against the live DocTree + optional paint host — **P6-02**.
///
/// Request: Action serialised as `{ "name", "steps": [{ "commandId", "params", "enabled", "modal" }] }`.
/// Pixel-backed steps (`applyFilter`, `paintStroke`, `galleryFilter`, `liquifyCommit`) run on
/// the paint workspace when present; structural steps always mutate DOC.
#[wasm_bindgen]
#[must_use]
pub fn psy_play_action(action_json: &str) -> String {
    guarded("psy_play_action", || {
        let action: psyclone_core::history::Action =
            serde_json::from_str(action_json).map_err(|e| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("play_action json: {e}"),
                )
            })?;
        DOC.with(|d| {
            PAINT.with(|p| {
                let mut doc_slot = d.borrow_mut();
                if doc_slot.is_none() {
                    let uid = Ulid::from_parts(1, 1).map_err(|e| {
                        PsyError::new(PsyErrorCode::Internal, format!("ulid: {e}"))
                    })?;
                    *doc_slot = Some(Document::new(DocumentId(uid), 800, 600)?);
                }
                let doc = doc_slot.as_mut().ok_or_else(|| {
                    PsyError::new(PsyErrorCode::Internal, "play_action: doc missing")
                })?;
                let mut paint_slot = p.borrow_mut();
                match psyclone_core::history::play_action_with_paint(
                    doc,
                    paint_slot.as_mut(),
                    &action,
                ) {
                    Ok(()) => Ok(true),
                    Err(e) => Err(PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        format!(
                            "play_action step {}: {}: {}",
                            e.step_index, e.command_id, e.message
                        ),
                    )),
                }
            })
        })
    })
}

/// Artboard ops on the live DocTree — **P6-15**.
///
/// Coarse JSON batch (Spine Rule 3), not per-layer chatter.
///
/// Request:
/// ```json
/// { "op": "autoNest"|"setMembership"|"list"|"new"|"delete"|"setBounds"|
///         "seed"|"clear"|"reparent"|"rename",
///   "layerId"?: string, "artboardId"?: string | null,
///   "x"?: number, "y"?: number, "width"?: number, "height"?: number,
///   "name"?: string, "cx"?: number, "cy"?: number,
///   "boards"?: SeedBoard[], "membership"?: { [layerId]: artboardId },
///   "activeId"?: string }
/// ```
/// Response (ok): op-specific object, e.g. `{ "artboardId": "ab-1" }` or board list.
#[wasm_bindgen]
#[must_use]
pub fn psy_artboard_op(request_json: &str) -> String {
    guarded("psy_artboard_op", || {
        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct SeedBoard {
            id: String,
            name: String,
            #[serde(default)]
            x: i32,
            #[serde(default)]
            y: i32,
            #[serde(default)]
            width: i32,
            #[serde(default)]
            height: i32,
            #[serde(default)]
            prevent_auto_nest: bool,
        }
        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct ArtboardReq {
            op: String,
            #[serde(default)]
            layer_id: Option<String>,
            #[serde(default)]
            artboard_id: Option<String>,
            #[serde(default)]
            name: Option<String>,
            #[serde(default)]
            x: Option<i32>,
            #[serde(default)]
            y: Option<i32>,
            #[serde(default)]
            width: Option<i32>,
            #[serde(default)]
            height: Option<i32>,
            #[serde(default)]
            cx: Option<i32>,
            #[serde(default)]
            cy: Option<i32>,
            /// Bulk seed: boards array
            #[serde(default)]
            boards: Option<Vec<SeedBoard>>,
            /// Bulk seed: membership map layerId → artboardId
            #[serde(default)]
            membership: Option<std::collections::HashMap<String, String>>,
            #[serde(default)]
            active_id: Option<String>,
            /// setBackground: "transparent"|"white"|"black"|"custom"
            #[serde(default)]
            background: Option<String>,
            /// setPreventNest
            #[serde(default)]
            prevent_auto_nest: Option<bool>,
        }
        let req: ArtboardReq = serde_json::from_str(request_json).map_err(|e| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                format!("artboard_op json: {e}"),
            )
        })?;
        DOC.with(|d| {
            let mut doc_slot = d.borrow_mut();
            if doc_slot.is_none() {
                let uid = Ulid::from_parts(1, 1).map_err(|e| {
                    PsyError::new(PsyErrorCode::Internal, format!("ulid: {e}"))
                })?;
                *doc_slot = Some(Document::new(DocumentId(uid), 800, 600)?);
            }
            let doc = doc_slot.as_mut().ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "artboard_op: doc missing")
            })?;
            match req.op.as_str() {
                "list" => {
                    let boards: Vec<serde_json::Value> = doc
                        .artboards
                        .boards
                        .iter()
                        .map(|b| {
                            serde_json::json!({
                                "id": b.id,
                                "name": b.name,
                                "x": b.bounds.x,
                                "y": b.bounds.y,
                                "width": b.bounds.width,
                                "height": b.bounds.height,
                                "preventAutoNest": b.prevent_auto_nest,
                            })
                        })
                        .collect();
                    let membership: serde_json::Map<String, serde_json::Value> = doc
                        .artboards
                        .membership
                        .iter()
                        .map(|(k, v)| (k.clone(), serde_json::Value::String(v.clone())))
                        .collect();
                    Ok(serde_json::json!({
                        "boards": boards,
                        "membership": membership,
                        "activeId": doc.artboards.active_id,
                    }))
                }
                "new" => {
                    let id = req
                        .artboard_id
                        .clone()
                        .unwrap_or_else(|| format!("ab-{}", doc.artboards.boards.len() + 1));
                    let name = req.name.as_deref().unwrap_or("");
                    let bounds = psyclone_protocol::DocRect {
                        x: req.x.unwrap_or(0),
                        y: req.y.unwrap_or(0),
                        width: req.width.unwrap_or(800).max(1),
                        height: req.height.unwrap_or(600).max(1),
                    };
                    let id = psyclone_core::document::new_artboard(doc, id, name, bounds);
                    Ok(serde_json::json!({ "artboardId": id }))
                }
                "delete" => {
                    let id = req.artboard_id.as_deref().ok_or_else(|| {
                        PsyError::new(PsyErrorCode::InvalidDocument, "delete needs artboardId")
                    })?;
                    let ok = psyclone_core::document::delete_artboard(doc, id);
                    Ok(serde_json::json!({ "ok": ok }))
                }
                "setMembership" => {
                    let lid = req.layer_id.as_deref().ok_or_else(|| {
                        PsyError::new(PsyErrorCode::InvalidDocument, "setMembership needs layerId")
                    })?;
                    // Distinguish missing key (clear) from present null is hard in JSON —
                    // use artboardId: omit or "" to clear, non-empty to set.
                    let bid = req
                        .artboard_id
                        .as_deref()
                        .filter(|s| !s.is_empty());
                    let ok = psyclone_core::document::set_layer_membership(doc, lid, bid);
                    if !ok {
                        return Err(PsyError::new(
                            PsyErrorCode::InvalidDocument,
                            "setMembership: unknown artboard",
                        ));
                    }
                    Ok(serde_json::json!({ "ok": true, "artboardId": bid }))
                }
                "autoNest" => {
                    let lid = req.layer_id.as_deref().ok_or_else(|| {
                        PsyError::new(PsyErrorCode::InvalidDocument, "autoNest needs layerId")
                    })?;
                    let cx = req.cx.unwrap_or(0);
                    let cy = req.cy.unwrap_or(0);
                    let bid = psyclone_core::document::auto_nest_layer(doc, lid, cx, cy);
                    Ok(serde_json::json!({ "artboardId": bid }))
                }
                "setBounds" => {
                    let id = req.artboard_id.as_deref().ok_or_else(|| {
                        PsyError::new(PsyErrorCode::InvalidDocument, "setBounds needs artboardId")
                    })?;
                    let bounds = psyclone_protocol::DocRect {
                        x: req.x.unwrap_or(0),
                        y: req.y.unwrap_or(0),
                        width: req.width.unwrap_or(1).max(1),
                        height: req.height.unwrap_or(1).max(1),
                    };
                    let ok = psyclone_core::document::set_artboard_bounds(doc, id, bounds);
                    Ok(serde_json::json!({ "ok": ok }))
                }
                "rename" => {
                    let id = req.artboard_id.as_deref().ok_or_else(|| {
                        PsyError::new(PsyErrorCode::InvalidDocument, "rename needs artboardId")
                    })?;
                    let name = req.name.as_deref().unwrap_or("");
                    let ok = psyclone_core::document::rename_artboard(doc, id, name);
                    Ok(serde_json::json!({ "ok": ok }))
                }
                "setBackground" => {
                    use psyclone_core::document::ArtboardBackground;
                    let id = req.artboard_id.as_deref().ok_or_else(|| {
                        PsyError::new(
                            PsyErrorCode::InvalidDocument,
                            "setBackground needs artboardId",
                        )
                    })?;
                    let bg = match req.background.as_deref().unwrap_or("white") {
                        "transparent" => ArtboardBackground::Transparent,
                        "black" => ArtboardBackground::Black,
                        "custom" => ArtboardBackground::Custom,
                        _ => ArtboardBackground::White,
                    };
                    let ok = psyclone_core::document::set_artboard_background(doc, id, bg, None);
                    Ok(serde_json::json!({ "ok": ok }))
                }
                "setPreventNest" => {
                    let id = req.artboard_id.as_deref().ok_or_else(|| {
                        PsyError::new(
                            PsyErrorCode::InvalidDocument,
                            "setPreventNest needs artboardId",
                        )
                    })?;
                    let prevent = req.prevent_auto_nest.unwrap_or(true);
                    let ok = psyclone_core::document::set_prevent_auto_nest(doc, id, prevent);
                    Ok(serde_json::json!({ "ok": ok }))
                }
                "seed" => {
                    use psyclone_core::document::{seed_artboards, Artboard};
                    let boards_in = req.boards.unwrap_or_default();
                    let boards: Vec<Artboard> = boards_in
                        .into_iter()
                        .map(|b| {
                            let mut a = Artboard::new(
                                b.id,
                                b.name,
                                psyclone_protocol::DocRect {
                                    x: b.x,
                                    y: b.y,
                                    width: b.width.max(1),
                                    height: b.height.max(1),
                                },
                            );
                            a.prevent_auto_nest = b.prevent_auto_nest;
                            a
                        })
                        .collect();
                    let membership = req.membership.unwrap_or_default();
                    let n = boards.len();
                    let m = membership.len();
                    seed_artboards(doc, boards, membership, req.active_id);
                    Ok(serde_json::json!({ "boards": n, "members": m }))
                }
                "clear" => {
                    psyclone_core::document::clear_artboards(doc);
                    Ok(serde_json::json!({ "ok": true }))
                }
                "reparent" => {
                    let (groups, layers) =
                        psyclone_core::document::reparent_members_into_groups(doc)?;
                    Ok(serde_json::json!({
                        "groupsCreated": groups,
                        "layersReparented": layers,
                    }))
                }
                other => Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("artboard_op unknown op: {other}"),
                )),
            }
        })
    })
}

/// Shape text with optional OpenType face bytes — **P3-15**.
///
/// Request JSON: `{ "text": string, "fontSize": number, "fontB64"?: string, "faceIndex"?: number }`.
/// When `fontB64` is missing or invalid, returns stub half-em advances (same as core
/// without a face). Response is a wire `Result` of a serialised [`GlyphRun`].
///
/// Coarse batch: one font blob + whole string, not per-glyph chatter (Spine Rule 3).
#[wasm_bindgen]
#[must_use]
pub fn psy_shape_text(request_json: &str) -> String {
    guarded("psy_shape_text", || {
        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct ShapeReq {
            text: String,
            font_size: f32,
            #[serde(default)]
            font_b64: Option<String>,
            #[serde(default)]
            face_index: Option<u32>,
        }
        let req: ShapeReq = serde_json::from_str(request_json).map_err(|e| {
            PsyError::new(PsyErrorCode::ProtocolMismatch, "could not decode shape request")
                .with_context("detail", e.to_string())
        })?;
        let font_data = match req.font_b64.as_deref() {
            Some(b64) if !b64.is_empty() => Some(b64_decode(b64)?),
            _ => None,
        };
        let run = psyclone_core::text::shape_text(
            &req.text,
            req.font_size.max(0.1),
            font_data.as_deref(),
            req.face_index.unwrap_or(0),
        );
        Ok(run)
    })
}

/// Font fallback itemize — **P3-16** / `06` §4.12.
///
/// Request: `{ "text": string, "requestedFamily"?: string }`.
/// Response: `FallbackResolve` JSON (original family preserved; runs with substitutions).
#[wasm_bindgen]
#[must_use]
pub fn psy_resolve_fallback(request_json: &str) -> String {
    guarded("psy_resolve_fallback", || {
        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Req {
            text: String,
            #[serde(default)]
            requested_family: Option<String>,
        }
        let req: Req = serde_json::from_str(request_json).map_err(|e| {
            PsyError::new(
                PsyErrorCode::ProtocolMismatch,
                "could not decode fallback request",
            )
            .with_context("detail", e.to_string())
        })?;
        let chain =
            psyclone_core::text::FallbackChain::new(psyclone_core::text::default_policy_faces());
        let family = req.requested_family.unwrap_or_else(|| "sans-serif".into());
        let res = psyclone_core::text::resolve_fallback(&req.text, &family, &chain);
        Ok(res)
    })
}

// ---------------------------------------------------------------------------
// 03 §6.5 — the memory-growth guard
// ---------------------------------------------------------------------------

/// **`03` §6.5 part 1.** The current memory epoch.
///
/// "Bumped on every `WebAssembly.Memory.grow()`. Any view created at an older epoch is
/// poison." `TileLeaseManager` validates this on every access in debug builds and on
/// every `release()` in release builds.
#[wasm_bindgen]
#[must_use]
pub fn memory_epoch() -> u32 {
    counted("memory_epoch", current_epoch)
}

/// The epoch, without counting a crossing. **Internal callers use this one.**
///
/// The distinction matters to `08` §B.4.5: the counter measures *boundary* crossings,
/// and a Rust-to-Rust call is not one. Counting it would inflate the number the budget
/// assertion fires on and make the HUD lie in the safe direction, which is worse than
/// not counting at all.
fn current_epoch() -> u32 {
    MEMORY_EPOCH.with(|e| *e.borrow())
}

/// Open a lease. **`03` §6.5 part 2**: the core cannot grow memory while a lease is
/// outstanding.
///
/// Returns the epoch the lease was minted at, which is what the view records.
#[wasm_bindgen]
#[must_use]
pub fn psy_lease_open() -> u32 {
    counted("psy_lease_open", || {
        OPEN_LEASES.with(|n| *n.borrow_mut() += 1);
        current_epoch()
    })
}

/// Release a lease. Idempotent below zero — a double release is a client bug that must
/// not become an underflow panic.
#[wasm_bindgen]
pub fn psy_lease_release() {
    counted("psy_lease_release", || {
        OPEN_LEASES.with(|n| {
            let mut n = n.borrow_mut();
            *n = n.saturating_sub(1);
        });
    });
}

/// How many leases are open. Exported for the regression test in `10` §8.2 and for the
/// perf HUD.
#[wasm_bindgen]
#[must_use]
pub fn psy_open_lease_count() -> u32 {
    counted("psy_open_lease_count", open_leases)
}

/// The open-lease count, without counting a crossing. See [`current_epoch`].
fn open_leases() -> u32 {
    OPEN_LEASES.with(|n| *n.borrow())
}

/// Grow the scratch arena to at least `bytes`, bumping the epoch if the backing
/// allocation moved.
///
/// **This is the one place that grows the heap** (`03` §6.5 part 1), and it is the one
/// place that increments [`memory_epoch`].
///
/// # Errors
///
/// `BudgetExceeded` with `would_grow: 1` in the context while any lease is open —
/// `03` §6.5 part 2's `WouldGrow`. The caller drains its leases and retries at the next
/// safepoint. ADR-021: this is an expected error value, never a panic.
#[wasm_bindgen]
#[must_use]
pub fn psy_scratch_reserve(bytes: u32) -> String {
    guarded("psy_scratch_reserve", || {
        if open_leases() > 0 {
            return Err(PsyError::new(
                PsyErrorCode::BudgetExceeded,
                "cannot grow the heap while a tile lease is open (03 §6.5)",
            )
            .with_context("would_grow", 1_u32)
            .with_context("open_leases", open_leases()));
        }
        let bumped = SCRATCH.with(|s| {
            let mut s = s.borrow_mut();
            let before_ptr = s.as_ptr() as usize;
            let before_cap = s.capacity();
            s.resize(bytes as usize, 0);
            s.shrink_to_fit();
            let moved = s.as_ptr() as usize != before_ptr || s.capacity() != before_cap;
            if moved {
                MEMORY_EPOCH.with(|e| *e.borrow_mut() += 1);
            }
            moved
        });
        Ok(ScratchInfo {
            ptr: scratch_offset(),
            len: scratch_length(),
            epoch: current_epoch(),
            grew: bumped,
        })
    })
}

/// What a caller needs to mint a view over the scratch arena.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScratchInfo {
    ptr: u32,
    len: u32,
    epoch: u32,
    grew: bool,
}

/// Byte offset of the scratch arena within the linear memory.
#[wasm_bindgen]
#[must_use]
pub fn scratch_ptr() -> u32 {
    counted("scratch_ptr", scratch_offset)
}

/// Length of the scratch arena in bytes.
#[wasm_bindgen]
#[must_use]
pub fn scratch_len() -> u32 {
    counted("scratch_len", scratch_length)
}

/// The offset, without counting a crossing. See [`current_epoch`].
fn scratch_offset() -> u32 {
    SCRATCH.with(|s| u32::try_from(s.borrow().as_ptr() as usize).unwrap_or(0))
}

/// The length, without counting a crossing. See [`current_epoch`].
fn scratch_length() -> u32 {
    SCRATCH.with(|s| u32::try_from(s.borrow().len()).unwrap_or(u32::MAX))
}

/// Write a recognisable pattern into the scratch arena so a test can tell a live view
/// from a detached one. Deterministic — CLAUDE.md §10 forbids `Math.random()`-style
/// non-reproducibility anywhere a result must be reproducible.
#[wasm_bindgen]
pub fn psy_scratch_fill(seed: u8) {
    counted("psy_scratch_fill", || {
        SCRATCH.with(|s| {
            for (i, b) in s.borrow_mut().iter_mut().enumerate() {
                *b = seed.wrapping_add(u8::try_from(i % 251).unwrap_or(0));
            }
        });
    });
}

/// `08` §B.4.5's session-cumulative boundary-crossing counter for this instance.
///
/// The returned figure **includes this call**, because reading the counter is itself a
/// crossing and pretending otherwise would make the number wrong in the direction that
/// flatters us.
#[wasm_bindgen]
#[must_use]
pub fn psy_crossings() -> u32 {
    counted("psy_crossings", || CROSSINGS.with(|c| *c.borrow()))
}

// ---------------------------------------------------------------------------
// 08 §B.4.1 — the frame-timing harness (P0-17), and 03 §14.1 — the log bridge (P0-20)
// ---------------------------------------------------------------------------

/// **One crossing per frame.** Close the core's open frame and open the next.
///
/// `08` §B.4.1 has both languages writing the same record; this is the seam. The
/// TypeScript recorder owns the frame timeline — it is the side with
/// `requestAnimationFrame` and `performance.now()` — and calls this once at the top of
/// each frame to (a) close the frame that just ended and get the core's counters for it,
/// and (b) open the new one so that crossings and phases recorded inside wasm during
/// this frame land in the right slot.
///
/// **One call, not two, and not one per phase.** Spine Rule 3: a per-phase call into
/// wasm would be exactly the chatter the rule forbids, and would spend `08` §B.4.5's
/// 32-crossing budget on measuring the 32-crossing budget.
///
/// Returns the closed [`FrameRecord`](psyclone_protocol::FrameRecord) as JSON, or a
/// `null` value on the first call of a session, when there is nothing to close.
#[wasm_bindgen]
#[must_use]
pub fn psy_perf_frame(frame_id: f64, begin_us: f64, present_us: f64) -> String {
    guarded("psy_perf_frame", || {
        let closed = psyclone_core::perf::end_frame(to_u64(present_us));
        psyclone_core::perf::begin_frame(to_u64(frame_id), to_u64(begin_us));
        Ok(closed)
    })
}

/// Drain up to `max_frames` of the core's ring, newest first, as JSON.
///
/// The HUD (`03` §14.2), `Help > Export Performance Trace` and ADR-022's diagnostic
/// bundle. **Not** a per-frame call: the ring is 600 frames and this allocates.
#[wasm_bindgen]
#[must_use]
pub fn psy_perf_drain(max_frames: u32) -> String {
    guarded("psy_perf_drain", || {
        Ok(psyclone_core::perf::recent(max_frames as usize))
    })
}

/// Reset the core's frame ring. Tests, and `Help > Reset counters`.
#[wasm_bindgen]
pub fn psy_perf_reset() {
    counted("psy_perf_reset", psyclone_core::perf::reset);
}

/// **`03` §14.1's drain.** Take everything in the core's log ring as a JSON array.
///
/// Called by `packages/core-bindings/src/log.ts` on ADR-022's 250 ms timer — one
/// crossing per drain regardless of how many records it carries. Oldest first, so the
/// host can merge into a chronological stream without re-sorting.
#[wasm_bindgen]
#[must_use]
pub fn psy_log_drain() -> String {
    counted("psy_log_drain", psyclone_core::log::drain_json)
}

/// Set the core's log threshold (ADR-022: settable at runtime, no restart).
///
/// Takes one of `trace` / `debug` / `info` / `warn` / `error`.
///
/// # Errors
///
/// `UnsupportedFeature` for an unknown level name — a typo in a diagnostics panel is an
/// error value, never a panic (ADR-021).
#[wasm_bindgen]
#[must_use]
pub fn psy_log_set_level(level: &str) -> String {
    guarded(
        "psy_log_set_level",
        || match psyclone_core::log::LogLevel::from_str_name(level) {
            Some(l) => {
                psyclone_core::log::set_min_level(l);
                Ok(l.as_str())
            }
            None => Err(
                PsyError::new(PsyErrorCode::UnsupportedFeature, "unknown log level")
                    .with_context("level", level),
            ),
        },
    )
}

/// How many records are waiting to be drained. HUD affordance.
#[wasm_bindgen]
#[must_use]
pub fn psy_log_pending() -> u32 {
    counted("psy_log_pending", || {
        u32::try_from(psyclone_core::log::pending()).unwrap_or(u32::MAX)
    })
}

/// Emit one record into the core's ring, so a test can prove the drain end to end.
///
/// Named `__test_` per `10` §8.1's convention, exactly as [`__test_panic`] is: the point
/// of the prefix is that a grep for the shipped surface excludes it.
#[wasm_bindgen]
pub fn __test_log(level: &str, scope: &str, msg: &str) {
    counted("__test_log", || {
        let level = psyclone_core::log::LogLevel::from_str_name(level)
            .unwrap_or(psyclone_core::log::LogLevel::Info);
        psyclone_core::log::record(level, scope, msg);
    });
}

/// `f64` (the only numeric type that crosses `wasm-bindgen` without a wrapper) to `u64`.
///
/// Saturating and NaN-safe: a timestamp is diagnostic, and `as` on a NaN is 0 while on a
/// huge value it is implementation-defined. Neither may become a panic (ADR-021).
#[allow(clippy::cast_possible_truncation, clippy::cast_sign_loss)]
fn to_u64(v: f64) -> u64 {
    if v.is_finite() && v > 0.0 {
        v as u64
    } else {
        0
    }
}

/// Force a panic, to prove ADR-021 rule 1 end to end.
///
/// `10` §8.1 requires a test named `panic_poisons_and_recovers`, and it cannot exist
/// without a way to make the core panic on demand. Named `__test_` exactly as `10` §8.1
/// writes it, so the grep in that section finds this.
#[wasm_bindgen]
#[must_use]
pub fn __test_panic() -> String {
    guarded("__test_panic", || -> Result<(), PsyError> {
        panic!("deliberate panic from __test_panic (10 §8.1)")
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    /// ADR-021 rule 1, tested on the native target where `catch_unwind` is the same
    /// mechanism. A panic must become a value, and the instance must stay usable.
    #[test]
    fn a_panic_becomes_an_internal_error_value() {
        let out = guarded("t", || -> Result<u32, PsyError> { panic!("boom") });
        assert!(out.contains(r#""ok":"false""#), "got {out}");
        assert!(out.contains(r#""code":"Internal""#), "got {out}");
        assert!(out.contains("1013"), "stable numeric code missing: {out}");
        // ...and the instance survives.
        let ok = guarded("t", || Ok(7_u32));
        assert!(ok.contains(r#""ok":"true""#), "got {ok}");
    }

    #[test]
    fn query_version_answers_with_the_core_version() {
        let out = psy_query(r#"{"kind":"Version"}"#);
        assert!(out.contains(r#""ok":"true""#), "got {out}");
        assert!(out.contains("0.1.0"), "got {out}");
    }

    #[test]
    fn a_malformed_request_is_a_protocol_mismatch_not_a_panic() {
        let out = psy_query("not json");
        assert!(out.contains(r#""code":"ProtocolMismatch""#), "got {out}");
    }

    #[test]
    fn shape_text_stub_without_face() {
        let out = psy_shape_text(r#"{"text":"Hi","fontSize":20.0}"#);
        assert!(out.contains(r#""ok":"true""#), "got {out}");
        // half-em advances at size 20 → 10 each
        assert!(out.contains("10") || out.contains("10.0"), "got {out}");
        assert!(out.contains("advances") || out.contains("glyphIds"), "got {out}");
    }

    #[test]
    fn shape_text_rejects_bad_json() {
        let out = psy_shape_text("not-json");
        assert!(out.contains(r#""code":"ProtocolMismatch""#), "got {out}");
    }

    #[test]
    fn empty_batch_is_rejected() {
        let out = psy_submit(
            r#"{"batchId":"b","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},"commands":[],"deadlineMs":null,"seq":1}"#,
        );
        assert!(out.contains(r#""code":"InvalidDocument""#), "got {out}");
    }

    /// `03` §6.5 part 2 — growth is refused while a lease is open, and the refusal is
    /// an error value carrying `would_grow`.
    #[test]
    fn growth_is_refused_while_a_lease_is_open() {
        let epoch_before = memory_epoch();
        let _minted_at = psy_lease_open();
        let out = psy_scratch_reserve(1 << 20);
        assert!(out.contains(r#""code":"BudgetExceeded""#), "got {out}");
        assert!(out.contains("would_grow"), "got {out}");
        assert_eq!(memory_epoch(), epoch_before, "epoch must not move");

        psy_lease_release();
        assert_eq!(psy_open_lease_count(), 0);
        let out = psy_scratch_reserve(1 << 20);
        assert!(out.contains(r#""ok":"true""#), "got {out}");
        assert!(memory_epoch() > epoch_before, "growth must bump the epoch");
    }

    #[test]
    fn double_release_does_not_underflow() {
        psy_lease_release();
        psy_lease_release();
        assert_eq!(psy_open_lease_count(), 0);
    }

    /// Helper: pull `rgba_b64` out of a `FlattenRgba` reply JSON.
    fn extract_rgba_b64(flat: &str) -> String {
        let marker = "\"rgba_b64\":\"";
        let idx = flat.find(marker).expect("rgba_b64 field present");
        let rest = &flat[idx + marker.len()..];
        let end = rest.find('"').expect("rgba_b64 terminated");
        rest[..end].to_string()
    }

    /// Item 2 — SetPaintLayerStyle must snapshot for Undo so Edit ▸ Undo
    /// actually clears the layer style a user just applied.
    #[test]
    fn set_paint_layer_style_is_undoable() {
        let w: i32 = 24;
        let h: i32 = 24;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        for y in 10..14 {
            for x in 10..14 {
                let o = ((y * w + x) * 4) as usize;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        let rgba_b64 = b64_encode(&rgba);
        let layer_id = LayerId::from(Ulid::from_parts(1, 42).unwrap()).to_string();

        let reset = psy_submit(&format!(
            r#"{{"batchId":"r","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[{{"op":"ResetPaintWorkspace","width":{w},"height":{h}}}],
                "deadlineMs":null,"seq":1}}"#,
        ));
        assert!(reset.contains(r#""ok":"true""#), "reset: {reset}");
        let load = psy_submit(&format!(
            r#"{{"batchId":"l","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[{{"op":"LoadLayerPixels","layer":"{layer_id}","x":0,"y":0,"width":{w},"height":{h},"rgba_b64":"{rgba_b64}"}}],
                "deadlineMs":null,"seq":2}}"#,
        ));
        assert!(load.contains(r#""ok":"true""#), "load: {load}");

        let before = extract_rgba_b64(&psy_query(&format!(
            r#"{{"kind":"FlattenRgba","roi":{{"x":0,"y":0,"width":{w},"height":{h}}}}}"#
        )));

        let apply = psy_submit(&format!(
            r#"{{"batchId":"s","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"Layer Style"}},
                "commands":[{{"op":"SetPaintLayerStyle","layer":"{layer_id}",
                    "effect":"dropShadow","enabled":true,"merge":false,
                    "distance":5.0,"size":5.0,"opacity":191,
                    "color_r":0,"color_g":0,"color_b":0,
                    "pattern_id":null,"spread":null,"choke":null,"noise":null,
                    "angle_deg":null,"use_global_light":null}}],
                "deadlineMs":null,"seq":3}}"#,
        ));
        assert!(apply.contains(r#""ok":"true""#), "apply: {apply}");
        let after = extract_rgba_b64(&psy_query(&format!(
            r#"{{"kind":"FlattenRgba","roi":{{"x":0,"y":0,"width":{w},"height":{h}}}}}"#
        )));
        assert_ne!(after, before, "drop shadow must change the flatten output");

        let undo = psy_submit(
            r#"{"batchId":"u","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},
                "commands":[{"op":"UndoPaint"}],
                "deadlineMs":null,"seq":4}"#,
        );
        assert!(undo.contains(r#""ok":"true""#), "undo: {undo}");
        let restored = extract_rgba_b64(&psy_query(&format!(
            r#"{{"kind":"FlattenRgba","roi":{{"x":0,"y":0,"width":{w},"height":{h}}}}}"#
        )));
        assert_eq!(
            restored, before,
            "Undo after SetPaintLayerStyle must restore the pre-style flatten exactly"
        );
    }

    /// Item 2 — a multi-step reorder (one batch, many ReorderPaintLayer
    /// commands as sent by Bring to Front) must count as a single Undo entry
    /// so one press reverts the whole move.
    #[test]
    fn reorder_layer_batch_is_single_undo() {
        let w: i32 = 8;
        let h: i32 = 8;
        let id1 = LayerId::from(Ulid::from_parts(1, 201).unwrap()).to_string();
        let id2 = LayerId::from(Ulid::from_parts(1, 202).unwrap()).to_string();
        let id3 = LayerId::from(Ulid::from_parts(1, 203).unwrap()).to_string();

        let reset = psy_submit(&format!(
            r#"{{"batchId":"r","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[
                    {{"op":"ResetPaintWorkspace","width":{w},"height":{h}}},
                    {{"op":"EnsurePaintLayer","layer":"{id1}","fill_white":false}},
                    {{"op":"EnsurePaintLayer","layer":"{id2}","fill_white":false}},
                    {{"op":"EnsurePaintLayer","layer":"{id3}","fill_white":false}}
                ],
                "deadlineMs":null,"seq":1}}"#,
        ));
        assert!(reset.contains(r#""ok":"true""#), "setup: {reset}");

        fn layer_order_str() -> String {
            let info = psy_query(r#"{"kind":"WorkspaceInfo"}"#);
            let marker = "\"layer_ids\":[";
            let idx = info.find(marker).expect("layer_ids");
            let rest = &info[idx + marker.len()..];
            let end = rest.find(']').expect("layer_ids end");
            rest[..end].to_string()
        }

        let before_order = layer_order_str();
        // Bring id1 (bottom) all the way to front: 2 ReorderPaintLayer in one batch.
        let bring = psy_submit(&format!(
            r#"{{"batchId":"btf","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"Bring to Front"}},
                "commands":[
                    {{"op":"ReorderPaintLayer","layer":"{id1}","toward_top":true}},
                    {{"op":"ReorderPaintLayer","layer":"{id1}","toward_top":true}}
                ],
                "deadlineMs":null,"seq":2}}"#,
        ));
        assert!(bring.contains(r#""ok":"true""#), "bring: {bring}");
        let after_order = layer_order_str();
        assert_ne!(before_order, after_order, "reorder must change order");

        // One Undo press should restore the entire move.
        let undo = psy_submit(
            r#"{"batchId":"u","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},
                "commands":[{"op":"UndoPaint"}],
                "deadlineMs":null,"seq":3}"#,
        );
        assert!(undo.contains(r#""ok":"true""#), "undo: {undo}");
        assert_eq!(layer_order_str(), before_order, "one Undo must revert the full reorder");
    }

    /// Item 2 — EnsurePaintLayer and RemovePaintLayer must snapshot so Undo
    /// restores the previous layer stack.
    #[test]
    fn add_and_remove_paint_layer_are_undoable() {
        let w: i32 = 8;
        let h: i32 = 8;
        let reset = psy_submit(&format!(
            r#"{{"batchId":"r","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[{{"op":"ResetPaintWorkspace","width":{w},"height":{h}}}],
                "deadlineMs":null,"seq":1}}"#,
        ));
        assert!(reset.contains(r#""ok":"true""#), "reset: {reset}");

        fn layer_count() -> usize {
            let info = psy_query(r#"{"kind":"WorkspaceInfo"}"#);
            let marker = "\"layer_ids\":[";
            let idx = info.find(marker).expect("layer_ids");
            let rest = &info[idx + marker.len()..];
            let end = rest.find(']').expect("layer_ids end");
            if rest[..end].trim().is_empty() {
                0
            } else {
                rest[..end].matches('"').count() / 2
            }
        }

        let id1 = LayerId::from(Ulid::from_parts(1, 101).unwrap()).to_string();
        let id2 = LayerId::from(Ulid::from_parts(1, 102).unwrap()).to_string();
        assert_eq!(layer_count(), 0);

        let add1 = psy_submit(&format!(
            r#"{{"batchId":"e1","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"New Layer"}},
                "commands":[{{"op":"EnsurePaintLayer","layer":"{id1}","fill_white":false}}],
                "deadlineMs":null,"seq":2}}"#,
        ));
        assert!(add1.contains(r#""ok":"true""#), "add1: {add1}");
        assert_eq!(layer_count(), 1);

        let add2 = psy_submit(&format!(
            r#"{{"batchId":"e2","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"New Layer"}},
                "commands":[{{"op":"EnsurePaintLayer","layer":"{id2}","fill_white":false}}],
                "deadlineMs":null,"seq":3}}"#,
        ));
        assert!(add2.contains(r#""ok":"true""#), "add2: {add2}");
        assert_eq!(layer_count(), 2);

        let rm = psy_submit(&format!(
            r#"{{"batchId":"rm","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"Delete Layer"}},
                "commands":[{{"op":"RemovePaintLayer","layer":"{id2}"}}],
                "deadlineMs":null,"seq":4}}"#,
        ));
        assert!(rm.contains(r#""ok":"true""#), "rm: {rm}");
        assert_eq!(layer_count(), 1);

        // Undo delete → back to 2 layers.
        let undo = psy_submit(
            r#"{"batchId":"u1","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},
                "commands":[{"op":"UndoPaint"}],
                "deadlineMs":null,"seq":5}"#,
        );
        assert!(undo.contains(r#""ok":"true""#), "undo rm: {undo}");
        assert_eq!(layer_count(), 2);

        // Undo add2 → back to 1 layer.
        let undo2 = psy_submit(
            r#"{"batchId":"u2","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},
                "commands":[{"op":"UndoPaint"}],
                "deadlineMs":null,"seq":6}"#,
        );
        assert!(undo2.contains(r#""ok":"true""#), "undo add2: {undo2}");
        assert_eq!(layer_count(), 1);

        // Undo add1 → back to 0 layers.
        let undo3 = psy_submit(
            r#"{"batchId":"u3","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{"kind":"none"},
                "commands":[{"op":"UndoPaint"}],
                "deadlineMs":null,"seq":7}"#,
        );
        assert!(undo3.contains(r#""ok":"true""#), "undo add1: {undo3}");
        assert_eq!(layer_count(), 0);
    }

    /// End-to-end repro for the "Layer Style applies but nothing visible"
    /// handoff item 3: a drop shadow set through the submit path must show up
    /// in `FlattenRgba` as non-zero alpha pixels outside the layer's opaque
    /// region.
    #[test]
    fn drop_shadow_shows_up_in_shell_flatten() {
        // Build a 32x32 opaque white square (12..20, 12..20) inside a 32x32 canvas.
        let w: i32 = 32;
        let h: i32 = 32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        for y in 12..20 {
            for x in 12..20 {
                let o = ((y * w + x) * 4) as usize;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        let rgba_b64 = b64_encode(&rgba);
        // Deterministic ULID — matches `layerIdFromMirrorKey` canonical path when a
        // mirror key is already a 26-char Crockford ULID (uppercased on the wire).
        let layer_id = LayerId::from(Ulid::from_parts(1, 7).unwrap()).to_string();

        // 1. Reset workspace to 32x32 so the test is hermetic.
        let reset = psy_submit(&format!(
            r#"{{"batchId":"reset","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[{{"op":"ResetPaintWorkspace","width":{w},"height":{h}}}],
                "deadlineMs":null,"seq":1}}"#,
        ));
        assert!(reset.contains(r#""ok":"true""#), "reset: {reset}");

        // 2. Load pixels into the layer.
        let load = psy_submit(&format!(
            r#"{{"batchId":"load","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"none"}},
                "commands":[{{"op":"LoadLayerPixels","layer":"{layer_id}","x":0,"y":0,"width":{w},"height":{h},"rgba_b64":"{rgba_b64}"}}],
                "deadlineMs":null,"seq":2}}"#,
        ));
        assert!(load.contains(r#""ok":"true""#), "load: {load}");

        // 3. Apply drop shadow matching the Layer Style dialog defaults.
        let style = psy_submit(&format!(
            r#"{{"batchId":"style","documentId":"d","baseRevision":null,"transaction":"atomic",
                "history":{{"kind":"entry","label":"Layer Style"}},
                "commands":[{{"op":"SetPaintLayerStyle","layer":"{layer_id}",
                    "effect":"dropShadow","enabled":true,"merge":false,
                    "distance":5.0,"size":5.0,"opacity":191,
                    "color_r":0,"color_g":0,"color_b":0,
                    "pattern_id":null,"spread":null,"choke":null,"noise":null,
                    "angle_deg":null,"use_global_light":null}}],
                "deadlineMs":null,"seq":3}}"#,
        ));
        assert!(style.contains(r#""ok":"true""#), "style: {style}");

        // 4. Flatten the full canvas. Decode the base64 and look for shadow.
        let flat = psy_query(&format!(
            r#"{{"kind":"FlattenRgba","roi":{{"x":0,"y":0,"width":{w},"height":{h}}}}}"#
        ));
        assert!(flat.contains(r#""ok":"true""#), "flatten: {flat}");
        // Pull `rgba_b64` out of the response.
        let marker = "\"rgba_b64\":\"";
        let idx = flat.find(marker).expect("rgba_b64 field present");
        let rest = &flat[idx + marker.len()..];
        let end = rest.find('"').expect("rgba_b64 terminated");
        let pixels = b64_decode(&rest[..end]).expect("decode flatten");
        assert_eq!(pixels.len(), (w * h * 4) as usize);
        // Outside the opaque square (shadow expected down-right at distance ≈ 5).
        let mut saw_shadow = false;
        for y in 20..30i32 {
            for x in 20..30i32 {
                let o = ((y * w + x) * 4) as usize;
                if pixels[o + 3] > 0 {
                    saw_shadow = true;
                    break;
                }
            }
            if saw_shadow {
                break;
            }
        }
        assert!(
            saw_shadow,
            "drop shadow should produce visible alpha outside the opaque square after SetPaintLayerStyle + FlattenRgba"
        );
    }
}
