//! Tiled, copy-on-write layer storage — component **C32** (`03` §4).
//!
//! Spec: [`04-Document-Model.md` §5.1–§5.3, §5.7], **Spine C1/C5**, **Spine A1**,
//! **ADR-006**, **ADR-013**.
//!
//! # The one thing to get right
//!
//! Spine A1 rule 1: **`tileSize` is a per-[`TileStore`] field, persisted in `.psy`**,
//! not a compile-time constant. Rule 2: the default is **128×128 at every bit depth**.
//! Rule 3: the permitted set is exactly `{64, 128, 256, 512}`. Rule 4: GPU work batches
//! over fixed **512×512 atlas pages**, so an atlas page holds `(512/tile_size)²` tiles,
//! *not* "4×4".
//!
//! CLAUDE.md §9 names the trap: "a literal `128` in a loop bound, a tile-index
//! computation, an atlas-packing routine or a `.psy` reader is a bug that stays
//! invisible until it meets a document written at another size — and the Phase 1
//! `bench/tile-size-sweep` exists precisely to change the default." Everything in this
//! module therefore reads [`TileStore::tile_size`]; the only literal `128` in the
//! crate is [`DEFAULT_TILE_SIZE`].
//!
//! # Phase 1 status in this module
//!
//! - **P1-01** (`store.rs`): sparsity, Solid, `read` / `try_compact` / `exact_bounds`.
//! - **P1-02** (`cow.rs`): [`TileSnapshot`], `snapshot` / `restore`, Solid-aware COW.
//! - **P1-03** (`mip.rs`): [`MipPyramid`] lazy gen, invalidate-up, level selection.
//! - **P1-04** (`cache.rs`): [`TileCache`] LRU, hard budget, pin, HUD snapshot.
//! - **P1-05** (`scratch.rs`): [`ScratchStore`] trait (+ in-memory stub).
//! - **P1-06** (`fixed.rs`): [`FixedBuffer`] dab-sized flat scratch (A3).

mod cache;
mod cow;
mod depth;
mod f32;
mod fixed;
mod mip;
mod pressure;
mod scratch;
mod store;

pub use cache::{
    AdmitMeta, CacheKey, DEFAULT_DESKTOP_BUDGET, DEFAULT_IPAD_BUDGET, EvictClass,
    INDEX_OVERHEAD_BYTES, SOLID_PAYLOAD_BYTES, TileCache,
};
pub use cow::TileSnapshot;
pub use depth::{
    blends_linear, bytes_per_pixel, expand_u8_channel, quantize_u16_channel, render_target_format,
    rgba8_to_rgba16, rgba16_to_rgba8,
};
pub use f32::{
    f32_documents_blend_linear, linear_f32_to_rgba8, linear_to_srgb, rgba8_to_linear_f32,
    srgb_to_linear,
};
pub use fixed::{FIXED_BUFFER_MAX_BYTES, FixedBuffer};
pub use mip::{MAX_MIP_LEVEL_CAP, MipPyramid};
pub use pressure::{
    PressureLevel, PressureResponse, budget_user_raisable, classify_pressure,
    desktop_default_budget_bytes, ipad_tile_budget_bytes, response_for,
};
pub use scratch::{
    FsyncPolicy, MemoryScratch, ScratchError, ScratchHealth, ScratchStore, verify_payload_checksum,
};
pub use store::TileStore;

use psyclone_protocol::{DocRect, PsyError, PsyErrorCode, PsyResult};

/// Re-exported so a caller that reasons about tiles imports one module. The type
/// itself belongs to the protocol crate (`04` §2.3) because it crosses the boundary.
pub use psyclone_protocol::TileCoord;

/// The default storage tile edge, in pixels.
///
/// **Spine A1 rule 2**, superseding `04` §5.1's earlier 256/128 split: 128×128 at every
/// bit depth. This is the *default for a new store*, not a global constant — see the
/// module docs. It is the only literal `128` in `psyclone-core`.
pub const DEFAULT_TILE_SIZE: u16 = 128;

/// **Spine A1 rule 3.** Nothing else is a legal `tile_size`.
pub const PERMITTED_TILE_SIZES: [u16; 4] = [64, 128, 256, 512];

/// **Spine A1 rule 4.** GPU work batches over fixed 512×512 atlas pages assembled from
/// storage tiles, which is what makes storage granularity and GPU granularity
/// independent. The GPU never sees a storage tile.
pub const ATLAS_PAGE_SIZE: u16 = 512;

/// Sample format of a store's pixels. `04` §5.2 (`BitDepth`); Spine §3 ships U8 in v1,
/// U16 in v2, F32 in v3.
#[derive(
    Debug, Clone, Copy, PartialEq, Eq, Hash, Default, serde::Serialize, serde::Deserialize,
)]
#[serde(rename_all = "camelCase")]
pub enum BitDepth {
    /// 8 bits per channel. v1.
    #[default]
    U8,
    /// 16 bits per channel. v2.
    U16,
    /// 32-bit float per channel. v3. Blends **linearly** (Spine A2).
    F32,
}

impl BitDepth {
    /// Bytes occupied by one channel sample.
    #[must_use]
    pub const fn bytes_per_sample(self) -> usize {
        match self {
            Self::U8 => 1,
            Self::U16 => 2,
            Self::F32 => 4,
        }
    }
}

/// The "all one colour" optimisation payload. Up to 4 channels at up to 32 bits.
/// (`04` §5.2.)
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default)]
pub struct SolidPixel(pub [u8; 16]);

impl SolidPixel {
    /// Bytes one pixel occupies for the given channel layout.
    #[must_use]
    pub const fn stride(channel_count: u8, depth: BitDepth) -> usize {
        channel_count as usize * depth.bytes_per_sample()
    }

    /// The leading `stride` bytes of this solid colour (the per-pixel pattern).
    #[must_use]
    pub fn sample(self, stride: usize) -> [u8; 16] {
        let mut out = [0u8; 16];
        let n = stride.min(16);
        // Bounds-checked: CLAUDE.md §6 — no bare indexing in non-test core code.
        if let (Some(dst), Some(src)) = (out.get_mut(..n), self.0.get(..n)) {
            dst.copy_from_slice(src);
        }
        out
    }

    /// If every pixel in `bytes` is identical, return that colour; otherwise `None`.
    ///
    /// Used by [`TileStore::try_compact`] (`04` §5.2).
    #[must_use]
    pub fn if_uniform(bytes: &[u8], channel_count: u8, depth: BitDepth) -> Option<Self> {
        let stride = Self::stride(channel_count, depth);
        if stride == 0 || stride > 16 || bytes.is_empty() || !bytes.len().is_multiple_of(stride) {
            return None;
        }
        let first = bytes.get(..stride)?;
        let uniform = bytes.chunks(stride).skip(1).all(|chunk| chunk == first);
        if !uniform {
            return None;
        }
        let mut arr = [0u8; 16];
        if let Some(dst) = arr.get_mut(..stride) {
            dst.copy_from_slice(first);
        }
        Some(Self(arr))
    }

    /// Whether `pixel` (a single-sample slice of length `stride`) equals this solid.
    #[must_use]
    pub fn matches_sample(self, pixel: &[u8], stride: usize) -> bool {
        let n = stride.min(16).min(pixel.len());
        match (pixel.get(..n), self.0.get(..n)) {
            (Some(p), Some(s)) => p == s,
            _ => false,
        }
    }
}

/// Residency of one tile. (`04` §5.2.)
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TileState {
    /// Not in the index. Reads return the store's `default_pixel`. **Costs 0 bytes.**
    /// An all-transparent tile is absent, not allocated — `04` §5.2 calls this "the
    /// single most important property of the store".
    Absent,
    /// Every pixel identical. Costs 16 bytes, not 64 KiB.
    Solid(SolidPixel),
    /// Real pixel data, resident in memory.
    Resident,
    /// Written since the last commit; must be flushed before eviction.
    Dirty,
    /// Serialized to scratch, not resident (Spine C4). Page-in is **P1-05**.
    Paged,
}

/// Content-addressed handle into the scratch store (`04` §5.6).
///
/// Shape only in P1-01: the trait and OPFS/Node impls are **P1-05**. A `Paged` tile
/// keeps this so the index entry survives eviction without retaining the payload.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct ScratchRef {
    /// Truncated content hash of the compressed tile record (`04` §9.4 shape).
    pub hash: [u8; 16],
}

/// The immutable-once-shared pixel payload. **Straight (non-premultiplied) alpha**
/// (ADR-010). (`04` §5.2.)
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TileData {
    /// Length is `tile_size² · channel_count · bytes_per_sample`.
    pub bytes: Box<[u8]>,
}

impl TileData {
    /// A tile filled with the store's default pixel.
    ///
    /// The default pixel is a 16-byte pattern (`04` §5.2 `SolidPixel`); the stride it
    /// repeats at is `channel_count · bytes_per_sample`, which is why this takes both
    /// rather than assuming RGBA8.
    #[must_use]
    pub fn filled(
        bytes_per_tile: usize,
        channel_count: u8,
        depth: BitDepth,
        default_pixel: SolidPixel,
    ) -> Self {
        let stride = SolidPixel::stride(channel_count, depth).max(1);
        let mut bytes = vec![0u8; bytes_per_tile].into_boxed_slice();
        // Transparent black is the overwhelmingly common case and is already zero, so
        // the memset is skipped entirely for it.
        if default_pixel.0.iter().take(stride).any(|b| *b != 0) {
            // `zip` rather than a slice index: CLAUDE.md §6 requires bounds-checked
            // access here and clippy::indexing_slicing is denied for this crate. The
            // iterator form is also what lets LLVM hoist the check out of the loop.
            for chunk in bytes.chunks_mut(stride) {
                for (dst, src) in chunk.iter_mut().zip(default_pixel.0.iter()) {
                    *dst = *src;
                }
            }
        }
        Self { bytes }
    }
}

/// One entry in a store's tile index. (`04` §5.2.)
#[derive(Debug, Clone)]
pub struct Tile {
    /// Where this tile lives in the grid.
    pub coord: TileCoord,
    /// Residency.
    pub state: TileState,
    /// `None` for `Absent` and `Solid`. **`Arc::strong_count` IS the COW refcount;
    /// there is no second counter** (Spine C5).
    pub data: Option<std::sync::Arc<TileData>>,
    /// Scratch handle when `state == Paged`. Populated by **P1-05**.
    pub scratch: Option<ScratchRef>,
    /// Monotonic clock used by the LRU. Not a wall time.
    pub last_use: u64,
    /// Pinned tiles are exempt from eviction (an open lease, `03` §6.5).
    pub pinned: bool,
}

/// Everything needed to construct a [`TileStore`]. `04` §5.2's constructor arguments,
/// gathered so the ADR-013 sweep rig can vary one field and hold the rest.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct TileStoreSpec {
    /// **Spine A1.** Permitted values are [`PERMITTED_TILE_SIZES`]; the default is
    /// [`DEFAULT_TILE_SIZE`].
    pub tile_size: u16,
    /// Sample format.
    pub depth: BitDepth,
    /// 4 = RGBA, 2 = GA, 1 = mask/channel. (`04` §5.2.)
    pub channel_count: u8,
    /// The value of an `Absent` tile. Transparent black for layers, `defaultColor` for
    /// masks.
    pub default_pixel: SolidPixel,
}

impl Default for TileStoreSpec {
    /// Spine A1 rule 2: 128×128, at every depth, RGBA8, transparent black.
    fn default() -> Self {
        Self {
            tile_size: DEFAULT_TILE_SIZE,
            depth: BitDepth::U8,
            channel_count: 4,
            default_pixel: SolidPixel([0; 16]),
        }
    }
}

/// Identity of a store within a document. (`04` §2.3 `TileStoreId`.)
#[derive(
    Debug,
    Clone,
    Copy,
    PartialEq,
    Eq,
    Hash,
    PartialOrd,
    Ord,
    Default,
    serde::Serialize,
    serde::Deserialize,
)]
#[serde(transparent)]
pub struct TileStoreId(pub u32);

/// Validate a [`TileStoreSpec`] without building a store. Shared by the constructor.
pub(crate) fn validate_spec(spec: &TileStoreSpec) -> PsyResult<()> {
    if !PERMITTED_TILE_SIZES.contains(&spec.tile_size) {
        return Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            "tile_size outside the permitted set",
        )
        .with_context("tile_size", u32::from(spec.tile_size))
        .with_context("permitted", "64,128,256,512")
        .with_user_message("error.tileSize.unsupported"));
    }
    if spec.channel_count == 0 || spec.channel_count > 4 {
        return Err(
            PsyError::new(PsyErrorCode::InvalidDocument, "channel_count must be 1..=4")
                .with_context("channel_count", u32::from(spec.channel_count)),
        );
    }
    Ok(())
}

/// Document-space rect of non-default pixels inside one resident tile.
///
/// Returns `None` when every sample equals `default_pixel` (the tile contributes
/// nothing to exact bounds).
pub(crate) fn scan_nondefault_bounds(
    bytes: &[u8],
    channel_count: u8,
    depth: BitDepth,
    default_pixel: SolidPixel,
    tile_origin_x: i32,
    tile_origin_y: i32,
    tile_size: u16,
) -> Option<DocRect> {
    let stride = SolidPixel::stride(channel_count, depth);
    if stride == 0 || bytes.is_empty() {
        return None;
    }
    let t = i32::from(tile_size);
    let mut min_x = i32::MAX;
    let mut min_y = i32::MAX;
    let mut max_x = i32::MIN;
    let mut max_y = i32::MIN;
    let mut found = false;

    for (i, chunk) in bytes.chunks(stride).enumerate() {
        if default_pixel.matches_sample(chunk, stride) {
            continue;
        }
        let i = i as i32;
        let px = i.rem_euclid(t);
        let py = i.div_euclid(t);
        let x = tile_origin_x.saturating_add(px);
        let y = tile_origin_y.saturating_add(py);
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
        found = true;
    }

    if !found {
        return None;
    }
    Some(DocRect {
        x: min_x,
        y: min_y,
        width: max_x.saturating_sub(min_x).saturating_add(1),
        height: max_y.saturating_sub(min_y).saturating_add(1),
    })
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use super::*;
    use std::sync::Arc;

    fn store(tile_size: u16) -> TileStore {
        TileStore::new(
            TileStoreId(1),
            TileStoreSpec {
                tile_size,
                ..TileStoreSpec::default()
            },
        )
        .expect("permitted size")
    }

    /// Spine A1 rule 2 — the default is 128 at every depth, and it is a *field*.
    #[test]
    fn default_spec_is_128_at_every_depth() {
        for depth in [BitDepth::U8, BitDepth::U16, BitDepth::F32] {
            let s = TileStore::new(
                TileStoreId(0),
                TileStoreSpec {
                    depth,
                    ..TileStoreSpec::default()
                },
            )
            .expect("default spec is valid");
            assert_eq!(
                s.tile_size(),
                DEFAULT_TILE_SIZE,
                "A1 rule 2: default at every depth"
            );
        }
    }

    /// Spine A1 rule 3 — and ADR-021: rejection is an `Err`, never a panic.
    #[test]
    fn unpermitted_tile_size_is_an_error_value() {
        for bad in [0u16, 1, 32, 100, 129, 1024] {
            let e = TileStore::new(
                TileStoreId(0),
                TileStoreSpec {
                    tile_size: bad,
                    ..TileStoreSpec::default()
                },
            )
            .expect_err("must reject");
            assert_eq!(e.code, PsyErrorCode::UnsupportedFeature);
        }
        for good in PERMITTED_TILE_SIZES {
            assert!(
                TileStore::new(
                    TileStoreId(0),
                    TileStoreSpec {
                        tile_size: good,
                        ..TileStoreSpec::default()
                    }
                )
                .is_ok()
            );
        }
    }

    /// Spine A1 rule 5's byte table, verbatim.
    #[test]
    fn bytes_per_tile_matches_a1_rule_5() {
        let cases = [
            (BitDepth::U8, 64 * 1024),   // RGBA8   = 64 KiB
            (BitDepth::U16, 128 * 1024), // RGBA16F = 128 KiB
            (BitDepth::F32, 256 * 1024), // RGBA32F = 256 KiB
        ];
        for (depth, expected) in cases {
            let s = TileStore::new(
                TileStoreId(0),
                TileStoreSpec {
                    depth,
                    ..TileStoreSpec::default()
                },
            )
            .expect("valid");
            assert_eq!(s.bytes_per_tile(), expected, "depth {depth:?}");
        }
    }

    /// Spine A1 rule 4 / CLAUDE.md §9 — `(512/tile_size)²`, "not 4×4".
    #[test]
    fn atlas_page_holds_the_right_tile_count_at_every_size() {
        assert_eq!(store(64).tiles_per_atlas_page(), 64);
        assert_eq!(store(DEFAULT_TILE_SIZE).tiles_per_atlas_page(), 16);
        assert_eq!(store(256).tiles_per_atlas_page(), 4);
        assert_eq!(store(512).tiles_per_atlas_page(), 1);
    }

    /// An all-transparent tile is absent, not allocated (`04` §5.2).
    #[test]
    fn absent_tiles_cost_nothing() {
        let s = store(DEFAULT_TILE_SIZE);
        assert_eq!(s.present_tile_count(), 0);
        assert!(s.get(TileCoord::default()).is_none());
        assert!(s.extent().is_empty());
    }

    /// Absent reads answer from `default_pixel` without inserting an index entry.
    #[test]
    fn absent_read_allocates_nothing_into_the_index() {
        let mut s = store(DEFAULT_TILE_SIZE);
        let before = s.present_tile_count();
        let data = s
            .read(TileCoord {
                col: 9,
                row: -4,
                level: 0,
            })
            .expect("absent read");
        assert!(data.bytes.iter().all(|b| *b == 0));
        assert_eq!(s.present_tile_count(), before);
        assert!(
            s.get(TileCoord {
                col: 9,
                row: -4,
                level: 0
            })
            .is_none()
        );
    }

    /// Spine C5 — `Arc::strong_count` IS the refcount, and a write to a shared payload
    /// clones. Value equality alone would also pass for a store that deep-copies on
    /// every write, so assert pointer *dis*identity (`10` §3.2's note on P-1).
    #[test]
    fn write_after_snapshot_clones_payload() {
        let mut s = store(DEFAULT_TILE_SIZE);
        let c = TileCoord {
            col: 0,
            row: 0,
            level: 0,
        };
        s.write(c).expect("first write")[0] = 7;

        let before = Arc::clone(s.get(c).and_then(|t| t.data.as_ref()).expect("resident"));
        let snap = s.snapshot();
        assert_eq!(Arc::strong_count(&before), 3, "store + local + snapshot");

        s.write(c).expect("second write")[0] = 9;

        let after = s.get(c).and_then(|t| t.data.as_ref()).expect("resident");
        assert!(
            !Arc::ptr_eq(&before, after),
            "C5: a write to a shared tile must clone"
        );
        assert_eq!(before.bytes[0], 7, "the snapshot must not see the write");
        assert_eq!(after.bytes[0], 9);
        assert_eq!(snap.tiles.len(), 1);
    }

    /// The other half of C5: an *unshared* tile is written in place. A store that
    /// clones unconditionally passes the test above and destroys ADR-006's O(1)
    /// duplication.
    #[test]
    fn write_without_sharing_does_not_clone() {
        let mut s = store(DEFAULT_TILE_SIZE);
        let c = TileCoord {
            col: 2,
            row: -3,
            level: 0,
        };
        s.write(c).expect("first write");
        let ptr = Arc::as_ptr(s.get(c).and_then(|t| t.data.as_ref()).expect("resident"));
        s.write(c).expect("second write");
        let ptr2 = Arc::as_ptr(s.get(c).and_then(|t| t.data.as_ref()).expect("resident"));
        assert_eq!(ptr, ptr2, "unshared writes must be in place");
    }

    #[test]
    fn extent_grows_by_whole_tiles_at_the_stores_own_size() {
        for size in PERMITTED_TILE_SIZES {
            let mut s = store(size);
            s.write(TileCoord {
                col: 1,
                row: 1,
                level: 0,
            })
            .expect("write");
            let e = s.extent();
            assert_eq!(e.x, i32::from(size));
            assert_eq!(e.width, i32::from(size));
        }
    }

    #[test]
    fn coord_at_handles_negative_document_space() {
        let s = store(DEFAULT_TILE_SIZE);
        assert_eq!(s.coord_at(0, 0).col, 0);
        assert_eq!(s.coord_at(-1, -1).col, -1);
        assert_eq!(s.coord_at(-i32::from(DEFAULT_TILE_SIZE), 0).col, -1);
        assert_eq!(s.coord_at(-i32::from(DEFAULT_TILE_SIZE) - 1, 0).col, -2);
    }

    /// `try_compact` round-trips a uniform tile through `Solid` (`04` §5.2, `11` §3.1).
    #[test]
    fn try_compact_round_trips_uniform_tile_through_solid() {
        let mut s = store(64);
        let c = TileCoord {
            col: 0,
            row: 0,
            level: 0,
        };
        // Uniform non-zero fill so the Solid path is exercised (zero would still work).
        let red = SolidPixel([0xCC, 0, 0, 0xFF, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        {
            let bytes = s.write(c).expect("write");
            for chunk in bytes.chunks_mut(4) {
                chunk.copy_from_slice(&red.0[..4]);
            }
        }
        assert!(s.try_compact(c), "uniform tile must compact");
        let tile = s.get(c).expect("index entry survives");
        assert_eq!(tile.state, TileState::Solid(red));
        assert!(tile.data.is_none(), "Solid drops the Arc payload");

        // Partial write promotes Solid back to Dirty with a full buffer.
        s.write(c).expect("promote")[0] = 0x11;
        let tile = s.get(c).expect("still present");
        assert_eq!(tile.state, TileState::Dirty);
        assert!(tile.data.is_some());
        assert_eq!(tile.data.as_ref().unwrap().bytes[0], 0x11);
        // The rest of the materialised solid colour survives.
        assert_eq!(tile.data.as_ref().unwrap().bytes[4], 0xCC);
    }

    /// Non-uniform tiles refuse to compact.
    #[test]
    fn try_compact_rejects_non_uniform() {
        let mut s = store(64);
        let c = TileCoord::default();
        s.write(c).expect("write")[0] = 1;
        s.write(c).expect("write")[4] = 2;
        assert!(!s.try_compact(c));
        assert_eq!(s.get(c).unwrap().state, TileState::Dirty);
    }

    /// `exact_bounds` scans pixels; empty (all-default) content yields `None`.
    #[test]
    fn exact_bounds_finds_inked_pixels_only() {
        let mut s = store(64);
        let c = TileCoord {
            col: 1,
            row: 2,
            level: 0,
        };
        {
            let bytes = s.write(c).expect("write");
            // One opaque pixel at local (3, 5).
            let i = (5 * 64 + 3) * 4;
            bytes[i] = 10;
            bytes[i + 1] = 20;
            bytes[i + 2] = 30;
            bytes[i + 3] = 255;
        }
        let b = s.exact_bounds().expect("has ink");
        let origin_x = i32::from(s.tile_size());
        let origin_y = 2 * i32::from(s.tile_size());
        assert_eq!(b.x, origin_x + 3);
        assert_eq!(b.y, origin_y + 5);
        assert_eq!(b.width, 1);
        assert_eq!(b.height, 1);

        // Clearing the only tile empties exact bounds and extent.
        s.clear(c);
        assert!(s.exact_bounds().is_none());
        assert!(s.extent().is_empty());
        assert_eq!(s.present_tile_count(), 0);
    }

    /// Solid tiles that equal `default_pixel` contribute nothing to exact bounds.
    #[test]
    fn solid_default_colour_is_invisible_to_exact_bounds() {
        let mut s = store(64);
        let c = TileCoord::default();
        s.write(c).expect("write"); // filled with default (transparent)
        assert!(s.try_compact(c));
        assert!(s.exact_bounds().is_none());
    }

    /// A solid non-default tile contributes its full tile rect to exact bounds.
    #[test]
    fn solid_nondefault_contributes_full_tile_to_exact_bounds() {
        let mut s = store(64);
        let c = TileCoord {
            col: 0,
            row: 0,
            level: 0,
        };
        let white = SolidPixel([255; 16]);
        {
            let bytes = s.write(c).expect("write");
            for chunk in bytes.chunks_mut(4) {
                chunk.copy_from_slice(&white.0[..4]);
            }
        }
        assert!(s.try_compact(c));
        let b = s.exact_bounds().expect("solid white");
        assert_eq!(b, s.tile_rect(c));
    }

    /// `read` of a Solid materialises pixels without a prior write promotion path.
    #[test]
    fn read_materialises_solid() {
        let mut s = store(64);
        let c = TileCoord::default();
        let px = SolidPixel([1, 2, 3, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        {
            let bytes = s.write(c).expect("write");
            for chunk in bytes.chunks_mut(4) {
                chunk.copy_from_slice(&px.0[..4]);
            }
        }
        assert!(s.try_compact(c));
        let data = s.read(c).expect("read solid");
        assert_eq!(&data.bytes[..4], &px.0[..4]);
        assert_eq!(&data.bytes[4..8], &px.0[..4]);
    }

    // ── P1-02 · COW / snapshot / restore (`04` §5.3) ─────────────────────────

    /// Restore rewinds pixels and drops tiles that were not in the snapshot.
    #[test]
    fn restore_rewinds_and_forgets_later_tiles() {
        let mut s = store(64);
        let a = TileCoord {
            col: 0,
            row: 0,
            level: 0,
        };
        let b = TileCoord {
            col: 1,
            row: 0,
            level: 0,
        };
        s.write(a).expect("write a")[0] = 11;
        let snap = s.snapshot();
        s.write(a).expect("mutate a")[0] = 99;
        s.write(b).expect("write b")[0] = 22;
        assert_eq!(s.present_tile_count(), 2);

        s.restore(&snap).expect("restore");
        assert_eq!(s.present_tile_count(), 1);
        assert!(s.get(b).is_none(), "tile b must be absent after restore");
        let data = s.read(a).expect("read a");
        assert_eq!(data.bytes[0], 11);
        assert_eq!(s.extent(), snap.extent);
    }

    /// Solid tiles survive snapshot/restore with pixel-identical content (P1-02).
    #[test]
    fn snapshot_includes_solid_tiles() {
        let mut s = store(64);
        let c = TileCoord::default();
        let red = SolidPixel([0xCC, 0, 0, 0xFF, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
        {
            let bytes = s.write(c).expect("write");
            for chunk in bytes.chunks_mut(4) {
                chunk.copy_from_slice(&red.0[..4]);
            }
        }
        assert!(s.try_compact(c));
        assert!(matches!(
            s.get(c).map(|t| t.state),
            Some(TileState::Solid(_))
        ));
        // Store stays Solid after snapshot.
        let snap = s.snapshot();
        assert_eq!(snap.tiles.len(), 1);
        assert!(matches!(
            s.get(c).map(|t| t.state),
            Some(TileState::Solid(_))
        ));

        s.clear(c);
        assert_eq!(s.present_tile_count(), 0);
        s.restore(&snap).expect("restore solid");
        let data = s.read(c).expect("read restored");
        assert_eq!(&data.bytes[..4], &red.0[..4]);
        assert_eq!(&data.bytes[4..8], &red.0[..4]);
    }

    /// After restore, a write against a still-held snapshot clones (Spine C5).
    #[test]
    fn write_after_restore_while_snap_held_clones() {
        let mut s = store(64);
        let c = TileCoord::default();
        s.write(c).expect("write")[0] = 1;
        let snap = s.snapshot();
        s.write(c).expect("mutate")[0] = 2;
        s.restore(&snap).expect("restore");
        // snap still holds the Arc; write must clone.
        let before = Arc::clone(s.get(c).and_then(|t| t.data.as_ref()).expect("resident"));
        assert!(Arc::strong_count(&before) >= 2);
        s.write(c).expect("write after restore")[0] = 3;
        let after = s.get(c).and_then(|t| t.data.as_ref()).expect("resident");
        assert!(!Arc::ptr_eq(&before, after));
        assert_eq!(before.bytes[0], 1);
        assert_eq!(after.bytes[0], 3);
    }

    /// Wrong store id or tile_size is an Err, never a panic (ADR-021).
    #[test]
    fn restore_rejects_mismatched_identity() {
        let mut s = store(64);
        let c = TileCoord::default();
        s.write(c).expect("write");
        let mut snap = s.snapshot();
        snap.store = TileStoreId(999);
        let err = s.restore(&snap).expect_err("wrong store id");
        assert_eq!(err.code, PsyErrorCode::InvalidDocument);

        let mut s2 = store(64);
        s2.write(c).expect("write");
        let mut snap2 = s2.snapshot();
        snap2.tile_size = 128; // different from this store's 64
        let err = s2.restore(&snap2).expect_err("wrong tile_size");
        assert_eq!(err.code, PsyErrorCode::InvalidDocument);
    }
}
