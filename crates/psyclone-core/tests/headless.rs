//! The headless contract, asserted rather than assumed — **ADR-033**, work item P0-29.
//!
//! Spec: [`03-Architecture-Overview.md` §3.3] and ADR-033 rule 1: *"`psyclone-core` builds
//! and **passes its full test suite** with no UI, no windowing and no GPU. The surface
//! that must work headless is: open and save (`.psy`, and the codecs registered in
//! `CodecHub`), `apply(cmds) -> Vec<Patch>` (ADR-032), the CPU composite path (`05` §11),
//! and validation (`04` §10)."*
//!
//! Most of that surface does not exist yet — Phase 0 has no document tree, no compositor
//! and no `.psy` writer. What exists is asserted here; the rest lands with the subsystem
//! that owns it, and this file is where each one proves it stayed headless.
//!
//! # What this file can and cannot catch
//!
//! It catches a core that *needs a host at run time*: an initialisation path reaching for
//! a GPU adapter, a canvas or a browser global would fail here, in a plain `cargo test`
//! with no display, no GPU and no browser.
//!
//! It cannot catch a core that merely *links* one — an unconditional `wgpu` in
//! `[dependencies]` still compiles and still passes. That half is `tools/arch-check`'s
//! job: it asserts `cargo tree -p psyclone-core --no-default-features` contains no GPU,
//! windowing or browser crate, and that `gpu` is not in the crate's `default` feature
//! list. Both halves run on every merge; neither is sufficient alone.

// A test may panic; that is how it reports. The crate-level ADR-021 denies are for
// non-test core code (CLAUDE.md §6).
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use psyclone_core::tiles::{
    BitDepth, PERMITTED_TILE_SIZES, TileCoord, TileStore, TileStoreId, TileStoreSpec,
};
use psyclone_core::{
    FracIndex, LayerId, LayerPosition, Patch, gpu_feature_enabled, version, version_banner,
};

/// ADR-033 rule 2 — the feature is default-off in the core. In a `--no-default-features`
/// build (`pnpm test:headless`) this must hold; in the workspace build the adapters turn
/// it on, which is exactly the split the ADR describes.
#[test]
#[cfg(not(feature = "gpu"))]
fn the_gpu_feature_is_off_in_a_headless_build() {
    assert!(
        !gpu_feature_enabled(),
        "the headless build has the GPU feature on — ADR-033 rule 2 requires it default-off"
    );
}

/// The feature must never be load-bearing for *correctness*. Whatever it is set to, the
/// core reports the same identity and behaves the same way; ADR-033 rule 2 allows it to
/// buy speed and nothing else.
#[test]
fn the_gpu_feature_changes_no_answer() {
    assert_eq!(version(), env!("CARGO_PKG_VERSION"));
    assert!(version_banner().starts_with("core "));
    // A build fact, not a capability probe — it is allowed to be either value here.
    let _ = gpu_feature_enabled();
}

/// The tile store — the one real subsystem Phase 0 has — runs with no GPU, no window and
/// no browser. At every permitted `tileSize` (Spine A1 rule 3), because a headless path
/// that only works at the default size is a headless path that breaks the first time the
/// ADR-013 sweep changes the default.
#[test]
fn the_tile_store_runs_with_no_host() {
    for (i, size) in PERMITTED_TILE_SIZES.into_iter().enumerate() {
        let spec = TileStoreSpec {
            tile_size: size,
            depth: BitDepth::U8,
            ..TileStoreSpec::default()
        };
        let mut store = TileStore::new(TileStoreId(i as u32), spec)
            .unwrap_or_else(|e| panic!("permitted tile size {size} rejected: {e}"));

        let coord = TileCoord {
            col: 1,
            row: -2,
            level: 0,
        };
        let expected = store.bytes_per_tile();
        let bytes = store
            .write(coord)
            .unwrap_or_else(|e| panic!("headless write failed at {size}: {e}"));
        assert_eq!(bytes.len(), expected);
        if let Some(first) = bytes.first_mut() {
            *first = 0xFF;
        }

        // Spine A1 rule 1: geometry is a function of the store's own tile_size, never of
        // a literal. Asserting it here keeps the headless job honest about A1 too.
        assert_eq!(store.tile_rect(coord).width, i32::from(size));
        assert_eq!(store.present_tile_count(), 1);

        // Spine C5: a snapshot shares tiles until written, and it needs no host either.
        let snap = store.snapshot();
        assert_eq!(snap.tiles.len(), 1);
        assert_eq!(snap.tile_size, size);

        // P1-01: absent read does not grow the index; try_compact + exact_bounds work
        // with no host (ADR-033).
        let absent = TileCoord {
            col: 99,
            row: 99,
            level: 0,
        };
        let before = store.present_tile_count();
        let _ = store
            .read(absent)
            .unwrap_or_else(|e| panic!("headless absent read failed at {size}: {e}"));
        assert_eq!(store.present_tile_count(), before);
        // A single-byte edit is non-uniform, so compact is a no-op; the call still
        // must not panic or allocate a host resource.
        let _ = store.try_compact(coord);
        let _ = store.exact_bounds();
    }
}

/// The wire vocabulary the headless surface speaks builds and answers with no host.
///
/// ADR-033 rule 1 names `apply(cmds) -> Vec<Patch>` as part of the headless surface. The
/// vocabulary landed with P0-30; the machine that speaks it lands with P1-37. What can be
/// asserted today is that minting an id, generating a sibling key and building a patch all
/// work in a process with no window, no GPU and no clock reading — the last one because
/// ADR-032 rule 4 requires `apply` to be pure, and a headless batch job is where an
/// ambient clock would first bite.
#[test]
fn the_patch_vocabulary_works_with_no_host() {
    let id = LayerId::parse("01ARZ3NDEKTSV4RRFFQ69G5FAV").expect("a canonical ULID parses");
    let frac = FracIndex::between(None, None).expect("the first key in an empty parent");
    let patch = Patch::SetPosition {
        id,
        position: LayerPosition::new(None, frac),
    };
    assert_eq!(patch.target(), &id);
    assert!(patch.changes_structure());
}
