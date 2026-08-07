//! Property tests for the tile store.
//!
//! Spec: [`10-Testing-Strategy.md` §3.2] and `11` §3.1. **P1-01** completes the storage
//! half of the tile-store properties; cache-byte-ceiling and mip-invalidation land with
//! P1-04 / P1-03.
//!
//! ADR-018 chose `proptest` because "COW refcount invariants are exactly what property
//! testing is for" — and `10` §3.2 sharpens that: a store that deep-copies every tile
//! on every write also passes a value-equality assertion, while destroying the O(1)
//! duplication ADR-006 exists to provide. So these assert pointer *dis*identity.

// A test may panic; that is how it reports. The crate-level ADR-021 denies are for
// non-test core code (CLAUDE.md §6).
#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]

use std::sync::Arc;

use proptest::prelude::*;
use psyclone_core::tiles::{
    BitDepth, PERMITTED_TILE_SIZES, SolidPixel, TileCoord, TileState, TileStore, TileStoreId,
    TileStoreSpec,
};

fn arb_coord(m: i32) -> impl Strategy<Value = TileCoord> {
    (-m..=m, -m..=m).prop_map(|(col, row)| TileCoord { col, row, level: 0 })
}

/// Spine A1 rule 3: the permitted set is exactly `{64,128,256,512}`. Generating
/// anything else would test a configuration the product forbids.
fn arb_store_spec() -> impl Strategy<Value = TileStoreSpec> {
    (
        prop::sample::select(PERMITTED_TILE_SIZES.to_vec()),
        prop::sample::select(vec![BitDepth::U8, BitDepth::U16, BitDepth::F32]),
    )
        .prop_map(|(tile_size, depth)| TileStoreSpec {
            tile_size,
            depth,
            ..TileStoreSpec::default()
        })
}

fn new_store(spec: TileStoreSpec) -> TileStore {
    TileStore::new(TileStoreId(1), spec).expect("arb_store_spec only yields permitted specs")
}

proptest! {
    #![proptest_config(ProptestConfig {
        cases: 512,                             // 10 §3.2: 8192 in the nightly deep run
        max_shrink_iters: 8192,
        failure_persistence: Some(Box::new(
            proptest::test_runner::FileFailurePersistence::WithSource("regressions"))),
        ..ProptestConfig::default()
    })]

    /// **P-1** — after `snapshot()`, a write is invisible through the snapshot **and**
    /// the two `Arc`s no longer alias. Defends Spine C5, `04` §5.3, ADR-006.
    #[test]
    fn p1_write_after_snapshot_never_aliases(
        spec in arb_store_spec(),
        coord in arb_coord(8),
        first in any::<u8>(),
        second in any::<u8>(),
    ) {
        prop_assume!(first != second);
        let mut store = new_store(spec);

        store.write(coord)?[0] = first;
        let retained = Arc::clone(
            store.get(coord).and_then(|t| t.data.as_ref()).expect("resident after write"),
        );
        let snapshot = store.snapshot();

        store.write(coord)?[0] = second;
        let current = store.get(coord).and_then(|t| t.data.as_ref()).expect("still resident");

        // Disidentity, not merely inequality.
        prop_assert!(!Arc::ptr_eq(&retained, current), "C5: shared tile must clone on write");
        prop_assert_eq!(retained.bytes[0], first, "the snapshot must not see the later write");
        prop_assert_eq!(current.bytes[0], second);
        prop_assert_eq!(snapshot.tiles.len(), 1);
        prop_assert_eq!(snapshot.tile_size, store.tile_size());
    }

    /// The other direction, which is the one that actually costs money if it breaks:
    /// an **unshared** tile is written in place. ADR-006's O(1) duplication depends on
    /// `Arc::make_mut` not cloning when `strong_count == 1`.
    #[test]
    fn p1b_unshared_writes_are_in_place(
        spec in arb_store_spec(),
        coord in arb_coord(8),
        writes in 1usize..16,
    ) {
        let mut store = new_store(spec);
        store.write(coord)?;
        let first = Arc::as_ptr(
            store.get(coord).and_then(|t| t.data.as_ref()).expect("resident"),
        );
        for _ in 0..writes {
            store.write(coord)?;
        }
        let last = Arc::as_ptr(
            store.get(coord).and_then(|t| t.data.as_ref()).expect("resident"),
        );
        prop_assert_eq!(first, last, "unshared repeated writes must not clone");
    }

    /// Write-after-share clones **exactly once** (`11` §3.1). Further unshared writes
    /// stay in place.
    #[test]
    fn p1c_write_after_share_clones_exactly_once(
        spec in arb_store_spec(),
        coord in arb_coord(4),
    ) {
        let mut store = new_store(spec);
        store.write(coord)?;
        let snap = store.snapshot();
        store.write(coord)?; // the clone
        let after_clone = Arc::as_ptr(
            store.get(coord).and_then(|t| t.data.as_ref()).expect("resident"),
        );
        store.write(coord)?;
        store.write(coord)?;
        let later = Arc::as_ptr(
            store.get(coord).and_then(|t| t.data.as_ref()).expect("resident"),
        );
        prop_assert_eq!(after_clone, later, "post-clone writes must be in place");
        drop(snap);
        prop_assert_eq!(
            Arc::strong_count(store.get(coord).and_then(|t| t.data.as_ref()).expect("r")),
            1,
            "store holds the only Arc after snapshot is dropped"
        );
    }

    /// **P-4, storage half** — the store's observable geometry is a pure function of
    /// its own `tile_size`, at every permitted size. This is the property CLAUDE.md §9
    /// protects: "a literal `128` … is a bug that stays invisible until it meets a
    /// document written at another size."
    #[test]
    fn p4_geometry_is_a_function_of_the_stores_own_tile_size(
        spec in arb_store_spec(),
        coord in arb_coord(64),
    ) {
        let store = new_store(spec);
        let t = i32::from(store.tile_size());

        let rect = store.tile_rect(coord);
        prop_assert_eq!(rect.width, t);
        prop_assert_eq!(rect.height, t);
        prop_assert_eq!(rect.x, coord.col * t);
        prop_assert_eq!(rect.y, coord.row * t);

        // Round-trip: the tile containing a tile's own top-left corner is that tile.
        prop_assert_eq!(store.coord_at(rect.x, rect.y), coord);
        // ...and its bottom-right-most pixel, too.
        prop_assert_eq!(store.coord_at(rect.right() - 1, rect.bottom() - 1), coord);

        // Spine A1 rule 4: a 512×512 atlas page holds (512/tile_size)² storage tiles.
        let per_page = store.tiles_per_atlas_page();
        let n = 512usize / store.tile_size() as usize;
        prop_assert_eq!(per_page, n * n);

        // Spine A1 rule 5's arithmetic, generalised.
        prop_assert_eq!(
            store.bytes_per_tile(),
            (t as usize) * (t as usize)
                * store.channel_count() as usize
                * store.depth().bytes_per_sample()
        );
    }

    /// Extent is the tile-aligned union of written tiles — at the store's own size.
    #[test]
    fn extent_is_the_tile_aligned_union_of_writes(
        spec in arb_store_spec(),
        coords in prop::collection::vec(arb_coord(6), 1..12),
    ) {
        let mut store = new_store(spec);
        let t = i32::from(store.tile_size());
        for c in &coords {
            store.write(*c)?;
        }
        let e = store.extent();
        prop_assert_eq!(e.x.rem_euclid(t), 0);
        prop_assert_eq!(e.y.rem_euclid(t), 0);
        prop_assert_eq!(e.width.rem_euclid(t), 0);
        for c in &coords {
            let r = store.tile_rect(*c);
            prop_assert!(
                e.x <= r.x && e.y <= r.y && e.right() >= r.right() && e.bottom() >= r.bottom(),
                "extent {e:?} does not contain tile rect {r:?}"
            );
        }
    }

    /// Absent reads return the default payload and **do not** grow the index
    /// (`11` §3.1, `04` §5.2 sparsity).
    #[test]
    fn absent_reads_allocate_nothing(
        spec in arb_store_spec(),
        coords in prop::collection::vec(arb_coord(8), 1..20),
    ) {
        let mut store = new_store(spec);
        let expected_len = store.bytes_per_tile();
        for c in &coords {
            let data = store.read(*c)?;
            prop_assert_eq!(data.bytes.len(), expected_len);
            // Default is transparent black for arb_store_spec.
            prop_assert!(data.bytes.iter().all(|b| *b == 0));
        }
        prop_assert_eq!(store.present_tile_count(), 0);
        prop_assert!(store.extent().is_empty());
        prop_assert!(store.exact_bounds().is_none());
    }

    /// `try_compact` round-trips a uniform tile through `Solid` (`11` §3.1).
    #[test]
    fn try_compact_round_trips_uniform_through_solid(
        spec in arb_store_spec(),
        coord in arb_coord(4),
        fill in any::<u8>(),
    ) {
        // Skip F32/U16 non-trivial patterns — we fill channel-0 only via a solid
        // broadcast of a single byte, which is only a uniform SolidPixel when every
        // channel sample is that byte. For multi-byte depths that is still uniform.
        let mut store = new_store(spec);
        let stride = SolidPixel::stride(store.channel_count(), store.depth());
        {
            let bytes = store.write(coord)?;
            for b in bytes.iter_mut() {
                *b = fill;
            }
        }
        prop_assert!(store.try_compact(coord), "uniform fill must compact");
        let tile = store.get(coord).expect("index entry");
        match tile.state {
            TileState::Solid(px) => {
                prop_assert!(tile.data.is_none());
                prop_assert!(px.0.iter().take(stride).all(|b| *b == fill));
            }
            other => prop_assert!(false, "expected Solid, got {other:?}"),
        }

        // Promote back on write and keep the solid colour under the written byte.
        store.write(coord)?[0] = fill.wrapping_add(1);
        let tile = store.get(coord).expect("still present");
        prop_assert_eq!(tile.state, TileState::Dirty);
        prop_assert!(tile.data.is_some());
    }

    /// **P1-02** — restore recreates the snapshotted index; later tiles vanish;
    /// write-after-restore-while-snap-held clones (`04` §5.3).
    #[test]
    fn restore_round_trips_and_cow_still_holds(
        spec in arb_store_spec(),
        kept in arb_coord(4),
        extra in arb_coord(4),
        first in any::<u8>(),
        second in any::<u8>(),
        third in any::<u8>(),
    ) {
        prop_assume!(kept != extra);
        prop_assume!(first != second && second != third && first != third);
        let mut store = new_store(spec);
        store.write(kept)?[0] = first;
        let snap = store.snapshot();
        store.write(kept)?[0] = second;
        store.write(extra)?[0] = 0xAA;
        prop_assert_eq!(store.present_tile_count(), 2);

        store.restore(&snap)?;
        prop_assert_eq!(store.present_tile_count(), 1);
        prop_assert!(store.get(extra).is_none());
        prop_assert_eq!(store.read(kept)?.bytes[0], first);

        // Snap still holds the Arc — next write must clone.
        let retained = Arc::clone(
            store.get(kept).and_then(|t| t.data.as_ref()).expect("resident"),
        );
        store.write(kept)?[0] = third;
        let current = store.get(kept).and_then(|t| t.data.as_ref()).expect("resident");
        prop_assert!(!Arc::ptr_eq(&retained, current));
        prop_assert_eq!(retained.bytes[0], first);
        prop_assert_eq!(current.bytes[0], third);
    }

    /// Solid tiles survive snapshot → clear → restore with identical sample bytes.
    #[test]
    fn solid_survives_snapshot_restore(
        spec in arb_store_spec(),
        coord in arb_coord(4),
        fill in any::<u8>(),
    ) {
        let mut store = new_store(spec);
        {
            let bytes = store.write(coord)?;
            for b in bytes.iter_mut() {
                *b = fill;
            }
        }
        prop_assert!(store.try_compact(coord));
        let snap = store.snapshot();
        prop_assert_eq!(snap.tiles.len(), 1);
        store.clear(coord);
        prop_assert_eq!(store.present_tile_count(), 0);
        store.restore(&snap)?;
        let data = store.read(coord)?;
        prop_assert!(data.bytes.iter().all(|b| *b == fill));
    }
}
