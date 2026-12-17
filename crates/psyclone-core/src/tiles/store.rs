//! [`TileStore`] — sparse tiled storage for one layer, mask or channel.
//!
//! Spec: `04` §5.2 (API), §5.3 (COW write rule via `Arc::make_mut`), §5.7 (lifecycle).
//! Work items **P1-01** (store) and **P1-02** (snapshots in `cow.rs`).

use std::sync::Arc;

use hashbrown::HashMap;
use psyclone_protocol::{DocRect, PsyError, PsyErrorCode, PsyResult};

use super::{
    ATLAS_PAGE_SIZE, BitDepth, MipPyramid, SolidPixel, Tile, TileCoord, TileData, TileState,
    TileStoreId, TileStoreSpec, scan_nondefault_bounds, validate_spec,
};

/// Tiled copy-on-write storage for one layer, mask or channel. (`04` §5.2.)
///
/// **Sparsity:** an all-transparent (default-pixel) tile is **absent** — not present in
/// the index, costing 0 bytes. That is "the single most important property of the store"
/// (`04` §5.2).
#[derive(Debug)]
pub struct TileStore {
    id: TileStoreId,
    /// **Per-store, Spine A1 rule 1.** Read it; never assume it.
    tile_size: u16,
    depth: BitDepth,
    channel_count: u8,
    default_pixel: SolidPixel,
    tiles: HashMap<TileCoord, Tile>,
    /// Tile-aligned union of all present tiles at level 0. Cheap `bounds`.
    extent: DocRect,
    /// Monotonic tick feeding `Tile::last_use`. Not a wall clock (`04` §5.2).
    clock: u64,
    /// Pre-filled payload answering [`Self::read`] for absent tiles without inserting
    /// an index entry and without allocating on the read path. Built once at
    /// construction from `default_pixel`.
    default_data: TileData,
    /// Cached result of [`Self::exact_bounds`]. `None` means dirty; `Some(v)` is the
    /// last computed answer (which may itself be `None` for an empty store).
    exact_bounds_cache: Option<Option<DocRect>>,
    /// Lazy mip pyramid (Spine C2 / **P1-03**). Level 0 is this store's index.
    mips: MipPyramid,
}

impl TileStore {
    /// Construct a store.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::UnsupportedFeature`] if `spec.tile_size` is outside
    /// [`super::PERMITTED_TILE_SIZES`] (Spine A1 rule 3) or `channel_count` is outside
    /// 1..=4. ADR-021: this is an error **value**, not a panic — a `.psy` written by a
    /// future build with a size we do not support must be reported, not crashed on.
    pub fn new(id: TileStoreId, spec: TileStoreSpec) -> PsyResult<Self> {
        validate_spec(&spec)?;
        let bytes_per_tile = (spec.tile_size as usize)
            .saturating_mul(spec.tile_size as usize)
            .saturating_mul(spec.channel_count as usize)
            .saturating_mul(spec.depth.bytes_per_sample());
        let default_data = TileData::filled(
            bytes_per_tile,
            spec.channel_count,
            spec.depth,
            spec.default_pixel,
        );
        Ok(Self {
            id,
            tile_size: spec.tile_size,
            depth: spec.depth,
            channel_count: spec.channel_count,
            default_pixel: spec.default_pixel,
            tiles: HashMap::new(),
            extent: DocRect::default(),
            clock: 0,
            default_data,
            exact_bounds_cache: Some(None),
            mips: MipPyramid::new(),
        })
    }

    /// This store's id.
    #[must_use]
    pub const fn id(&self) -> TileStoreId {
        self.id
    }

    /// **The per-store tile edge (Spine A1 rule 1).** Every tile-index computation,
    /// loop bound, atlas-packing routine and `.psy` reader must call this.
    #[must_use]
    pub const fn tile_size(&self) -> u16 {
        self.tile_size
    }

    /// Sample format.
    #[must_use]
    pub const fn depth(&self) -> BitDepth {
        self.depth
    }

    /// 4 = RGBA, 2 = GA, 1 = mask/channel.
    #[must_use]
    pub const fn channel_count(&self) -> u8 {
        self.channel_count
    }

    /// The value of an absent tile.
    #[must_use]
    pub const fn default_pixel(&self) -> SolidPixel {
        self.default_pixel
    }

    /// Bytes one resident tile of this store occupies.
    ///
    /// Spine A1 rule 5 pins the arithmetic at the default size = 16 384 px:
    /// **RGBA8 = 64 KiB · RGBA16F = 128 KiB · RGBA32F = 256 KiB.** (A1 explicitly
    /// corrects an earlier draft that mislabelled the RGBA16F figure as 256 KB.)
    #[must_use]
    pub const fn bytes_per_tile(&self) -> usize {
        let px = self.tile_size as usize * self.tile_size as usize;
        px * self.channel_count as usize * self.depth.bytes_per_sample()
    }

    /// How many storage tiles fit in one 512×512 GPU atlas page.
    ///
    /// **Spine A1 rule 4** — `(512 / tile_size)²`. CLAUDE.md §9: "not '4×4'". At
    /// `tile_size = 512` this is 1; at 64 it is 64.
    #[must_use]
    pub const fn tiles_per_atlas_page(&self) -> usize {
        let n = ATLAS_PAGE_SIZE as usize / self.tile_size as usize;
        n * n
    }

    /// Document-space rect covered by one tile of this store.
    #[must_use]
    pub const fn tile_rect(&self, coord: TileCoord) -> DocRect {
        let t = self.tile_size as i32;
        DocRect {
            x: coord.col * t,
            y: coord.row * t,
            width: t,
            height: t,
        }
    }

    /// Which tile contains a document-space pixel, at level 0.
    #[must_use]
    pub const fn coord_at(&self, x: i32, y: i32) -> TileCoord {
        let t = self.tile_size as i32;
        TileCoord {
            col: x.div_euclid(t),
            row: y.div_euclid(t),
            level: 0,
        }
    }

    /// Read-only fetch. Never allocates. `None` for an absent tile. (`04` §5.2.)
    #[must_use]
    pub fn get(&self, coord: TileCoord) -> Option<&Tile> {
        self.tiles.get(&coord)
    }

    /// Number of index entries, for the memory HUD. **Not** a byte count
    /// (`04` §5.2 `TileStoreHandle.presentTileCount`).
    #[must_use]
    pub fn present_tile_count(&self) -> usize {
        self.tiles.len()
    }

    /// Coordinates of present (non-sparse) tiles — used by `.psy` export (P2-33).
    #[must_use]
    pub fn present_coords(&self) -> Vec<TileCoord> {
        self.tiles.keys().copied().collect()
    }

    /// Tile-aligned union of all present tiles at level 0. (`04` §5.2.)
    #[must_use]
    pub const fn extent(&self) -> DocRect {
        self.extent
    }

    /// Read a tile's pixels, paging back from scratch and materialising `Solid` if
    /// needed. (`04` §5.2.)
    ///
    /// **Absent tiles** are answered from the store's pre-built default payload **without
    /// inserting an index entry** — sparsity stays free. That is the property
    /// `11` §3.1's "absent tile reads return `default_pixel` and allocate nothing"
    /// asserts.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::ScratchFailure`] when the tile is `Paged` and scratch page-in is
    /// not yet available (**P1-05** owns that path).
    pub fn read(&mut self, coord: TileCoord) -> PsyResult<&TileData> {
        if !self.tiles.contains_key(&coord) {
            return Ok(&self.default_data);
        }
        self.ensure_resident(coord)?;
        // After ensure_resident the entry has payload (or we returned Err).
        match self.tiles.get(&coord).and_then(|t| t.data.as_ref()) {
            Some(arc) => Ok(arc.as_ref()),
            None => Err(PsyError::new(
                PsyErrorCode::Internal,
                "ensure_resident left a tile without payload",
            )
            .with_context("col", coord.col)
            .with_context("row", coord.row)),
        }
    }

    /// **THE COW POINT.** `04` §5.3.
    ///
    /// Allocates if absent, materialises `Solid`, clones iff the payload is shared,
    /// marks the tile dirty and unions its rect into the extent. `Arc::make_mut` is the
    /// whole trick: it is "clone iff `strong_count > 1`", which is exactly what Krita's
    /// `acquire()`/`release()` pair does by hand.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::BudgetExceeded`] once the LRU ceiling (Spine C3 / **P1-04**) is
    /// wired in — an `Err` value, never a panic (ADR-021).
    /// [`PsyErrorCode::ScratchFailure`] for a `Paged` tile until **P1-05**.
    pub fn write(&mut self, coord: TileCoord) -> PsyResult<&mut [u8]> {
        self.ensure_resident(coord)?;
        self.clock = self.clock.saturating_add(1);
        let clock = self.clock;
        let tile_size = self.tile_size;
        let rect = {
            let t = i32::from(tile_size);
            DocRect {
                x: coord.col * t,
                y: coord.row * t,
                width: t,
                height: t,
            }
        };

        // COW + mark Dirty inside a scope so the tile borrow ends before mip
        // invalidation (which also needs `&mut self`).
        {
            let tile = match self.tiles.get_mut(&coord) {
                Some(t) => t,
                None => {
                    return Err(PsyError::new(
                        PsyErrorCode::Internal,
                        "ensure_resident did not insert the tile",
                    )
                    .with_context("col", coord.col)
                    .with_context("row", coord.row));
                }
            };
            tile.last_use = clock;
            let arc = match tile.data.as_mut() {
                Some(a) => a,
                None => {
                    return Err(PsyError::new(
                        PsyErrorCode::Internal,
                        "ensure_resident left a tile without payload",
                    )
                    .with_context("col", coord.col)
                    .with_context("row", coord.row));
                }
            };
            // Clones iff `Arc::strong_count(arc) > 1`; otherwise writes in place.
            let _data = Arc::make_mut(arc);
            tile.state = TileState::Dirty;
        }
        self.extent = self.extent.union(&rect);
        self.exact_bounds_cache = None;
        // Spine C2 / P1-03: dirty ancestors only; regeneration is lazy.
        self.invalidate_mips_above(coord);

        // Re-borrow for the caller. Unshared after make_mut above (or still unique).
        let tile = match self.tiles.get_mut(&coord) {
            Some(t) => t,
            None => {
                return Err(
                    PsyError::new(PsyErrorCode::Internal, "tile vanished during write")
                        .with_context("col", coord.col)
                        .with_context("row", coord.row),
                );
            }
        };
        let arc = match tile.data.as_mut() {
            Some(a) => a,
            None => {
                return Err(PsyError::new(
                    PsyErrorCode::Internal,
                    "tile lost payload during write",
                )
                .with_context("col", coord.col)
                .with_context("row", coord.row));
            }
        };
        Ok(&mut Arc::make_mut(arc).bytes)
    }

    /// Drop a tile back to `Absent`. O(1) remove; extent is recomputed so INV-24 holds.
    /// Used by erase-to-transparent and by crop. (`04` §5.2.)
    pub fn clear(&mut self, coord: TileCoord) {
        if self.tiles.remove(&coord).is_some() {
            self.recompute_extent();
            self.exact_bounds_cache = None;
            self.invalidate_mips_above(coord);
        }
    }

    /// Collapse a uniform tile to `Solid`. Called opportunistically after a write.
    /// Returns `true` when the tile was compacted. (`04` §5.2.)
    ///
    /// Scans only when the tile is `Resident` or `Dirty` with a payload. Shared
    /// payloads (history snapshots holding an `Arc`) are still compactable: we drop
    /// *our* `Arc` and keep the 16-byte solid; the snapshot retains the bytes.
    pub fn try_compact(&mut self, coord: TileCoord) -> bool {
        let channel_count = self.channel_count;
        let depth = self.depth;
        let Some(tile) = self.tiles.get_mut(&coord) else {
            return false;
        };
        match tile.state {
            TileState::Resident | TileState::Dirty => {}
            TileState::Absent | TileState::Solid(_) | TileState::Paged => return false,
        }
        let Some(arc) = tile.data.as_ref() else {
            return false;
        };
        let Some(solid) = SolidPixel::if_uniform(&arc.bytes, channel_count, depth) else {
            return false;
        };
        tile.state = TileState::Solid(solid);
        tile.data = None;
        // Exact bounds may shrink when a non-default solid equals default — recompute.
        self.exact_bounds_cache = None;
        true
    }

    /// Exact (not tile-aligned) bounds of non-default pixels. Scans; caches.
    /// (`04` §5.2.)
    ///
    /// Returns `None` when the store has no present tiles or every present sample equals
    /// `default_pixel`. Solid tiles equal to the default contribute nothing; solid
    /// non-default tiles contribute their full tile rect.
    pub fn exact_bounds(&mut self) -> Option<DocRect> {
        if let Some(cached) = self.exact_bounds_cache {
            return cached;
        }
        let computed = self.compute_exact_bounds();
        self.exact_bounds_cache = Some(computed);
        computed
    }

    // snapshot / restore live in `cow.rs` (P1-02).

    // ── internal / crate ──────────────────────────────────────────────────────

    /// Replace the cached tile-aligned extent. Used by [`Self::restore`].
    pub(crate) fn set_extent(&mut self, extent: DocRect) {
        self.extent = extent;
    }

    /// Drop the `exact_bounds` cache so the next scan recomputes.
    pub(crate) fn invalidate_exact_bounds_cache(&mut self) {
        self.exact_bounds_cache = None;
    }

    /// Direct access to the index for COW restore (same crate module tree only).
    pub(crate) fn tiles_map_mut(&mut self) -> &mut HashMap<TileCoord, Tile> {
        &mut self.tiles
    }

    /// Read-only index access for snapshot.
    pub(crate) fn tiles_map(&self) -> &HashMap<TileCoord, Tile> {
        &self.tiles
    }

    /// Monotonic clock (not wall time).
    pub(crate) fn clock(&self) -> u64 {
        self.clock
    }

    pub(crate) fn mips(&self) -> &MipPyramid {
        &self.mips
    }

    pub(crate) fn mips_mut(&mut self) -> &mut MipPyramid {
        &mut self.mips
    }

    /// Make `coord` a resident tile with a unique-or-shared `Arc<TileData>` ready for
    /// reading or writing. (`04` §5.3 `ensure_resident`.)
    ///
    /// | Prior state | Action |
    /// |---|---|
    /// | Absent (no entry) | Allocate filled with `default_pixel`, state `Resident` |
    /// | Solid(p) | Materialise full buffer of `p`, state `Resident` |
    /// | Resident / Dirty | No-op |
    /// | Paged | `ScratchFailure` until P1-05 |
    fn ensure_resident(&mut self, coord: TileCoord) -> PsyResult<()> {
        let bytes_per_tile = self.bytes_per_tile();
        let default_pixel = self.default_pixel;
        let channel_count = self.channel_count;
        let depth = self.depth;
        let clock = self.clock;

        use hashbrown::hash_map::Entry;
        match self.tiles.entry(coord) {
            Entry::Vacant(v) => {
                let data = Arc::new(TileData::filled(
                    bytes_per_tile,
                    channel_count,
                    depth,
                    default_pixel,
                ));
                v.insert(Tile {
                    coord,
                    state: TileState::Resident,
                    data: Some(data),
                    scratch: None,
                    last_use: clock,
                    pinned: false,
                });
                Ok(())
            }
            Entry::Occupied(mut o) => {
                let tile = o.get_mut();
                match tile.state {
                    TileState::Resident | TileState::Dirty => Ok(()),
                    TileState::Solid(pixel) => {
                        let data = Arc::new(TileData::filled(
                            bytes_per_tile,
                            channel_count,
                            depth,
                            pixel,
                        ));
                        tile.data = Some(data);
                        tile.state = TileState::Resident;
                        tile.scratch = None;
                        Ok(())
                    }
                    TileState::Paged => Err(PsyError::new(
                        PsyErrorCode::ScratchFailure,
                        "scratch page-in is not implemented until P1-05 (04 §5.6)",
                    )
                    .with_context("col", coord.col)
                    .with_context("row", coord.row)),
                    TileState::Absent => {
                        // An Absent entry should not live in the map; repair if it does.
                        let data = Arc::new(TileData::filled(
                            bytes_per_tile,
                            channel_count,
                            depth,
                            default_pixel,
                        ));
                        tile.data = Some(data);
                        tile.state = TileState::Resident;
                        tile.scratch = None;
                        Ok(())
                    }
                }
            }
        }
    }

    fn recompute_extent(&mut self) {
        let t = i32::from(self.tile_size);
        let mut extent = DocRect::default();
        for (coord, _) in &self.tiles {
            if coord.level != 0 {
                continue;
            }
            extent = extent.union(&DocRect {
                x: coord.col * t,
                y: coord.row * t,
                width: t,
                height: t,
            });
        }
        self.extent = extent;
    }

    fn compute_exact_bounds(&self) -> Option<DocRect> {
        let t = i32::from(self.tile_size);
        let mut acc = DocRect::default();
        let channel_count = self.channel_count;
        let depth = self.depth;
        let default_pixel = self.default_pixel;

        for (coord, tile) in &self.tiles {
            if coord.level != 0 {
                continue;
            }
            let origin_x = coord.col * t;
            let origin_y = coord.row * t;
            let piece = match tile.state {
                TileState::Solid(px) => {
                    let stride = SolidPixel::stride(channel_count, depth);
                    let sample = px.sample(stride);
                    if default_pixel.matches_sample(&sample, stride) {
                        None
                    } else {
                        Some(DocRect {
                            x: origin_x,
                            y: origin_y,
                            width: t,
                            height: t,
                        })
                    }
                }
                TileState::Resident | TileState::Dirty => tile.data.as_ref().and_then(|arc| {
                    scan_nondefault_bounds(
                        &arc.bytes,
                        channel_count,
                        depth,
                        default_pixel,
                        origin_x,
                        origin_y,
                        self.tile_size,
                    )
                }),
                // Until P1-05 can page in, treat paged content as fully covering the
                // tile — conservative, never under-reports ink.
                TileState::Paged => Some(DocRect {
                    x: origin_x,
                    y: origin_y,
                    width: t,
                    height: t,
                }),
                TileState::Absent => None,
            };
            if let Some(r) = piece {
                acc = acc.union(&r);
            }
        }

        if acc.is_empty() { None } else { Some(acc) }
    }
}
