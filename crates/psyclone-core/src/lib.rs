//! `psyclone-core` — the portable core.
//!
//! Spec: [`03-Architecture-Overview.md` §3.2, §4] (component inventory C31–C40) and
//! Spine Rule 1: "The document model, tile store, compositor, filters, history and PSD
//! I/O live in a Rust workspace."
//!
//! **This crate does not know what it is embedded in.** No `wasm-bindgen`, no `napi`,
//! no `uniffi`, no `web-sys`, no `js-sys` — `03` §2.1, enforced by `tools/arch-check`.
//!
//! # Headless is a first-class target (ADR-033, P0-29)
//!
//! This crate builds and passes its full test suite with **no UI, no windowing and no
//! GPU**: `pnpm build:headless` and `pnpm test:headless` (`03` §3.3) are
//! `--no-default-features` builds of exactly this crate, and a CI job runs both on every
//! merge (`09` §4 Phase 0 exit criterion 14). The GPU sits behind the default-off `gpu`
//! feature — see `Cargo.toml`'s `[features]` block for what that feature is and is not,
//! and [`gpu_feature_enabled`] for the value at runtime.
//!
//! The property being protected is that **the core depends on no host**, and ADR-033 is
//! blunt about why it is enforced continuously rather than audited once: it "is destroyed
//! by accretion and is expensive to recover once lost."
//!
//! # Phase status
//!
//! **P0-04** delivered the crate skeleton and [`version()`]. **P1-01** completes
//! [`tiles::TileStore`] (`04` §5.2): sparsity, `Solid` materialisation, `read`,
//! `try_compact`, `exact_bounds`. Mip pyramid, LRU cache and scratch paging are
//! **P1-03 / P1-04 / P1-05**. Every other module remains a documented stub until its
//! owning Phase 1 task.

#![forbid(unsafe_code)]
#![warn(missing_docs)]
// ADR-021 / CLAUDE.md §6 scopes the unwrap/expect/panic ban to non-test code.
// `#[cfg(test)] mod tests` blocks and dev-dependencies are allowed to panic as
// an intentional failure signal; silence the restriction lints there in one
// place so each test module does not need its own `#![allow]` preamble.
// `identity_op` / `erasing_op` catch idioms like `(0 * w + col) * 4` used in
// test helpers that compute pixel offsets with symmetric coordinates — the
// leading `0 *` is a readability choice, not a bug.
#![cfg_attr(
    test,
    allow(
        clippy::unwrap_used,
        clippy::expect_used,
        clippy::panic,
        clippy::erasing_op,
    )
)]
// Pixel-iteration code (paint, filters, codecs) operates on tight RGBA/RGB
// loops where `for c in 0..4 { rgba[o + c] = ... }` and `for i in 0..n { buf[i] = ... }`
// are the clearest way to express channel / pixel reads. Switching to iter+zip
// obscures the index relationships (e.g. source/dest planes at the same offset,
// or `i * 4 + c`), and the ADR-021 panic ban is already carried by `panic = "deny"`
// in Cargo.toml. Same reasoning for `collapsible_if`: many nested `if let` +
// bounds-check patterns read better left as-is.
#![allow(clippy::needless_range_loop)]
#![allow(clippy::collapsible_if)]
// Protocol / serialisation layer uses `Vec<(A, B, C, D, E, F, G)>` tuples that
// mirror the on-wire record shape; turning each into a struct would add a name
// per temporary with no gain to the reader.
#![allow(clippy::type_complexity)]
// Many paint/filter kernels keep `for px in buf.chunks_exact_mut(4) { px[i*4+c] = ... }`
// style where the inner `(i * 4 + c)` has a leading constant term in one branch
// and a non-constant in the other; identity_op would flag the constant branch.
// The symmetry is intentional and matches the paper-style pseudocode in nearby
// doc comments.
#![allow(clippy::identity_op)]

pub mod color;
pub mod composite;
pub mod document;
pub mod filters;
pub mod paint;
pub mod history;
pub mod log;
pub mod perf;
pub mod psd;
pub mod psy;
pub mod registry;
pub mod sched;
pub mod select;
pub mod style;
pub mod text;
pub mod tiles;
pub mod vector;

pub use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

/// Spine **A7**'s identity, ordering and patch primitives, re-exported so that an embedder
/// and the core's own tests reach them through one crate (P0-30; ADR-029/030/032).
///
/// They are *defined* in `psyclone-protocol` because they cross the boundary — in
/// commands, in the change feed and in the `.psy` manifest — and `03` §2 puts the wire
/// contract at layer 1. Note what is deliberately **not** re-exported: `LayerHandle`. It
/// is a runtime accelerator, never an identity (ADR-029 rule 4), and the document model
/// that owns an arena is P1-07's; re-exporting it from the core before there is an arena
/// would advertise a handle nobody can mint.
pub use psyclone_protocol::{
    BlobSlot, ContentHash, DocumentId, FracIndex, HistoryEntryId, Json, LayerId, LayerPosition,
    LayerSpec, Patch, PropertyPath, Ulid,
};

/// Whether this build of the core was compiled with the `gpu` feature (ADR-033 rule 2).
///
/// **False is the default and false is the interesting case**: a headless build — CLI
/// batch, server-side thumbnails, `cargo-fuzz`, `miri`, the fast test tier — must reach a
/// *correct* result with this false. The feature may only ever buy speed.
///
/// It is a build fact, not a capability probe: whether a GPU adapter actually exists is
/// `CoreCapabilities`' business (`03` §6.2), and on the wasm and napi targets that answer
/// comes from the host.
#[must_use]
pub const fn gpu_feature_enabled() -> bool {
    cfg!(feature = "gpu")
}

/// This build's core version — the crate version, taken from `Cargo.toml`.
///
/// `09` §4 Phase 0 exit criterion 3: "a React component displays the string returned by
/// `psyclone-core::version()` having crossed renderer → worker → wasm and back."
/// The demo script's line is `core 0.1.0 (wasm32-unknown-unknown)`; [`version()`]
/// supplies the number and [`target()`] the parenthetical.
#[must_use]
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// The target triple this core was compiled for.
///
/// There is no stable `std` API for the host triple, and the core must not gain a
/// build-script dependency for a diagnostic string, so this is assembled from the
/// `target_*` cfgs. It is a *label*, not a capability probe — capabilities come from
/// `CoreCapabilities` (`03` §6.2).
#[must_use]
pub fn target() -> &'static str {
    #[cfg(target_arch = "wasm32")]
    {
        "wasm32-unknown-unknown"
    }
    #[cfg(all(not(target_arch = "wasm32"), target_os = "windows"))]
    {
        "native-windows"
    }
    #[cfg(all(not(target_arch = "wasm32"), target_os = "macos"))]
    {
        "native-macos"
    }
    #[cfg(all(
        not(target_arch = "wasm32"),
        not(target_os = "windows"),
        not(target_os = "macos")
    ))]
    {
        "native-linux"
    }
}

/// The string Phase 0's demo script points at: `core 0.1.0 (wasm32-unknown-unknown)`.
///
/// Built here rather than in TypeScript so that changing it is a *Rust* edit — which is
/// what makes `09` §5 day 3's proof honest ("change it, rebuild, watch it change").
#[must_use]
pub fn version_banner() -> String {
    format!("core {} ({})", version(), target())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn version_is_the_crate_version() {
        assert_eq!(version(), "0.1.0");
    }

    #[test]
    fn banner_matches_the_phase_0_demo_shape() {
        // 09 §4 Phase 0 demo script step 4.
        let b = version_banner();
        assert!(b.starts_with("core 0.1.0 ("), "got {b}");
        assert!(b.ends_with(')'), "got {b}");
    }
}
