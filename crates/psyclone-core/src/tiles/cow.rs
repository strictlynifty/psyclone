//! Copy-on-write snapshots — **P1-02**, `04` §5.3, Spine **C5**, ADR-006.
//!
//! # The rules (verbatim from the spec)
//!
//! 1. A [`Tile`] owns an `Arc<TileData>`. **`Arc::strong_count` is the refcount** —
//!    there is no second counter.
//! 2. Every write goes through [`TileStore::write`] and hits `Arc::make_mut` — clone
//!    iff shared, in place otherwise. That COW point lives in `store.rs` and is not
//!    duplicated here.
//! 3. [`TileStore::snapshot`] clones the *index* (persistent [`im::HashMap`]) and
//!    bumps every `Arc`. Cost is O(present tiles) pointer copies — **no pixel copy**.
//! 4. [`TileStore::restore`] rewinds the index to a snapshot. Preferred cost is
//!    O(differing tiles): shared `Arc`s are left untouched.
//!
//! Solid tiles (`TileState::Solid`) do not hold an `Arc` in the live index. A snapshot
//! materialises them into an `Arc` *for the map only*, without mutating the store —
//! otherwise a compacted fill layer would vanish across undo.

use std::sync::Arc;

use psyclone_protocol::{PsyError, PsyErrorCode, PsyResult};

use super::{Tile, TileCoord, TileData, TileState, TileStore, TileStoreId};

/// A point-in-time view of a store's index. (`04` §5.3.)
///
/// `im::HashMap` is a persistent map: cloning a `TileSnapshot` is cheap, which is what
/// lets a `HistoryEntry` hold one per touched store (ADR-007).
#[derive(Debug, Clone)]
pub struct TileSnapshot {
    /// Which store this came from.
    pub store: TileStoreId,
    /// The store's `tile_size` at snapshot time. Carried because Spine A1 makes it
    /// per-store and a snapshot outlives nothing else that knows it.
    pub tile_size: u16,
    /// Tile-aligned extent at snapshot time.
    pub extent: psyclone_protocol::DocRect,
    /// Shared payloads. Every entry holds an `Arc` that keeps the tile alive.
    /// Solid tiles are materialised into an `Arc` at snapshot time (see module docs).
    pub tiles: im::HashMap<TileCoord, Arc<TileData>>,
}

impl TileStore {
    /// Clone the *index*, bumping every `Arc`. O(present tiles) pointer copies and
    /// refcount increments — **no pixel copying** for already-resident tiles.
    /// (`04` §5.3.)
    ///
    /// Solid tiles are expanded into a fresh `Arc` filled with the solid colour so
    /// they survive undo; that allocation is O(tile bytes) only for solid entries.
    #[must_use]
    pub fn snapshot(&self) -> TileSnapshot {
        let bytes_per_tile = self.bytes_per_tile();
        let channel_count = self.channel_count();
        let depth = self.depth();
        let mut map = im::HashMap::new();

        for (coord, tile) in self.tiles_map() {
            if coord.level != 0 {
                // Mip levels are not part of the base snapshot contract in P1-02;
                // P1-03 owns the pyramid. Level-0 only.
                continue;
            }
            match (&tile.state, &tile.data) {
                (TileState::Resident | TileState::Dirty, Some(arc)) => {
                    map.insert(*coord, Arc::clone(arc));
                }
                (TileState::Solid(px), _) => {
                    // Materialise for the snapshot only — store stays Solid.
                    let data = Arc::new(TileData::filled(
                        bytes_per_tile,
                        channel_count,
                        depth,
                        *px,
                    ));
                    map.insert(*coord, data);
                }
                // Paged without a resident Arc cannot be snapshotted until P1-05.
                (TileState::Paged, Some(arc)) => {
                    map.insert(*coord, Arc::clone(arc));
                }
                (TileState::Paged, None) | (TileState::Absent, _) | (_, None) => {}
            }
        }

        TileSnapshot {
            store: self.id(),
            tile_size: self.tile_size(),
            extent: self.extent(),
            tiles: map,
        }
    }

    /// Rewind this store to `snap`. O(differing tiles) when most `Arc`s still match.
    /// (`04` §5.3.)
    ///
    /// Restored entries are [`TileState::Resident`] (clean). The next write through a
    /// still-shared `Arc` clones exactly once via `Arc::make_mut` — that is the COW
    /// property history depends on.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvalidDocument`] when the snapshot belongs to a different store
    /// id or was taken at a different `tile_size` (Spine A1: size is per-store and
    /// must not be silently reinterpreted).
    pub fn restore(&mut self, snap: &TileSnapshot) -> PsyResult<()> {
        if snap.store != self.id() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TileSnapshot store id does not match this TileStore",
            )
            .with_context("snap_store", snap.store.0)
            .with_context("store", self.id().0));
        }
        if snap.tile_size != self.tile_size() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TileSnapshot tile_size does not match this TileStore (Spine A1)",
            )
            .with_context("snap_tile_size", u32::from(snap.tile_size))
            .with_context("store_tile_size", u32::from(self.tile_size())));
        }

        let clock = self.clock();
        // Drop index entries that are not in the snapshot (became absent again).
        self.tiles_map_mut()
            .retain(|coord, _| coord.level != 0 || snap.tiles.contains_key(coord));

        for (coord, arc) in &snap.tiles {
            let tiles = self.tiles_map_mut();
            match tiles.get_mut(coord) {
                Some(tile) => {
                    let already_shared = tile
                        .data
                        .as_ref()
                        .is_some_and(|existing| Arc::ptr_eq(existing, arc));
                    if already_shared && matches!(tile.state, TileState::Resident) {
                        continue;
                    }
                    tile.data = Some(Arc::clone(arc));
                    tile.state = TileState::Resident;
                    tile.scratch = None;
                    tile.last_use = clock;
                    tile.pinned = false;
                }
                None => {
                    tiles.insert(
                        *coord,
                        Tile {
                            coord: *coord,
                            state: TileState::Resident,
                            data: Some(Arc::clone(arc)),
                            scratch: None,
                            last_use: clock,
                            pinned: false,
                        },
                    );
                }
            }
        }

        self.set_extent(snap.extent);
        self.invalidate_exact_bounds_cache();
        // Restored level-0 content is authoritative; drop every mip (regenerate lazy).
        self.mips_mut().clear_all();
        Ok(())
    }
}