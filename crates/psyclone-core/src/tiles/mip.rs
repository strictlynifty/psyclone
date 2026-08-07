//! Lazy mipmap pyramid — **P1-03**, Spine **C2**, `04` §5.4, `05` §8.5.
//!
//! # Rules
//!
//! - Level 0 is the base [`TileStore`] index; it is never stored here.
//! - Higher levels are **lazy**: generated only when requested, never on write.
//! - Writes call [`MipPyramid::invalidate_above`] (up only). Regeneration is deferred.
//! - Downsample: **2×2 box on premultiplied** values, then store straight alpha
//!   (ADR-010). Straight-alpha averaging produces halos (`04` §5.4).
//! - Level selection: `clamp(floor(log2(1/zoom)), 0, max_level)` (`05` §8.5).
//! - `tile_size` is always read from the store (Spine A1) — never hard-coded.

use std::sync::Arc;

use hashbrown::{HashMap, HashSet};
use psyclone_protocol::{DocRect, PsyError, PsyErrorCode, PsyResult};

use super::{BitDepth, SolidPixel, Tile, TileCoord, TileData, TileState, TileStore};

/// Cap from `04` §5.4.
pub const MAX_MIP_LEVEL_CAP: u8 = 8;

/// Per-store mip pyramid. Index 0 holds **level 1** tiles; level 0 is the base store.
#[derive(Debug, Default)]
pub struct MipPyramid {
    /// `levels[i]` maps coordinates at mip level `i + 1`.
    levels: Vec<HashMap<TileCoord, Tile>>,
    /// Level-0 coords whose mip content is stale.
    dirty: HashSet<TileCoord>,
}

impl MipPyramid {
    /// Empty pyramid.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// `maxLevel = ceil(log2(max(extentW, extentH) / tileSize))`, capped at
    /// [`MAX_MIP_LEVEL_CAP`]. Empty extent → 0.
    #[must_use]
    pub fn max_level_for_extent(extent: DocRect, tile_size: u16) -> u8 {
        if extent.is_empty() || tile_size == 0 {
            return 0;
        }
        let longest = (extent.width.max(0) as u32).max(extent.height.max(0) as u32);
        let t = u32::from(tile_size);
        if longest <= t {
            return 0;
        }
        let ratio = longest.div_ceil(t);
        let mut level = 0u8;
        let mut v = 1u32;
        while v < ratio && level < MAX_MIP_LEVEL_CAP {
            v = v.saturating_mul(2);
            level = level.saturating_add(1);
        }
        level
    }

    /// `05` §8.5: `level = clamp(floor(log2(1/zoom)), 0, max_level)`.
    #[must_use]
    pub fn select_level(zoom: f64, max_level: u8) -> u8 {
        if max_level == 0 {
            return 0;
        }
        if !zoom.is_finite() || zoom <= 0.0 {
            return max_level;
        }
        if zoom >= 1.0 {
            return 0;
        }
        let raw = (1.0 / zoom).log2().floor();
        if !raw.is_finite() || raw <= 0.0 {
            return 0;
        }
        (raw as u8).min(max_level)
    }

    /// Mark ancestors of a level-0 write dirty and drop cached covering mips.
    pub fn invalidate_above(&mut self, level0: TileCoord, max_level: u8) {
        if level0.level != 0 {
            return;
        }
        self.dirty.insert(TileCoord {
            col: level0.col,
            row: level0.row,
            level: 0,
        });
        let cap = max_level.min(MAX_MIP_LEVEL_CAP);
        for l in 1..=cap {
            let ancestor = TileCoord {
                col: level0.col >> l,
                row: level0.row >> l,
                level: l,
            };
            if let Some(map) = self.levels.get_mut((l - 1) as usize) {
                map.remove(&ancestor);
            }
        }
    }

    /// Drop every mip tile and clear dirty flags (after restore / bulk clear).
    pub fn clear_all(&mut self) {
        self.levels.clear();
        self.dirty.clear();
    }

    /// Whether `coord` (any level) is covered by a dirty level-0 write.
    #[must_use]
    pub fn is_stale(&self, coord: TileCoord) -> bool {
        if coord.level == 0 {
            return self.dirty.contains(&coord);
        }
        let scale = 1i32 << coord.level;
        let x0 = coord.col.saturating_mul(scale);
        let y0 = coord.row.saturating_mul(scale);
        let x1 = x0.saturating_add(scale);
        let y1 = y0.saturating_add(scale);
        self.dirty.iter().any(|d| {
            d.level == 0 && d.col >= x0 && d.col < x1 && d.row >= y0 && d.row < y1
        })
    }

    fn clear_dirty_under(&mut self, coord: TileCoord) {
        if coord.level == 0 {
            self.dirty.remove(&coord);
            return;
        }
        let scale = 1i32 << coord.level;
        let x0 = coord.col.saturating_mul(scale);
        let y0 = coord.row.saturating_mul(scale);
        let x1 = x0.saturating_add(scale);
        let y1 = y0.saturating_add(scale);
        self.dirty
            .retain(|d| !(d.level == 0 && d.col >= x0 && d.col < x1 && d.row >= y0 && d.row < y1));
    }

    fn ensure_level_slot(&mut self, level: u8) {
        if level == 0 {
            return;
        }
        let idx = (level - 1) as usize;
        while self.levels.len() <= idx {
            self.levels.push(HashMap::new());
        }
    }

    /// Cached mip tile (level ≥ 1), if present.
    #[must_use]
    pub fn get(&self, coord: TileCoord) -> Option<&Tile> {
        if coord.level == 0 {
            return None;
        }
        self.levels
            .get((coord.level - 1) as usize)
            .and_then(|m| m.get(&coord))
    }

    fn insert(&mut self, tile: Tile) {
        let level = tile.coord.level;
        if level == 0 {
            return;
        }
        self.ensure_level_slot(level);
        let coord = tile.coord;
        if let Some(map) = self.levels.get_mut((level - 1) as usize) {
            map.insert(coord, tile);
        }
        self.clear_dirty_under(coord);
    }
}

impl TileStore {
    /// Max mip level for this store's extent (`04` §5.4).
    #[must_use]
    pub fn max_mip_level(&self) -> u8 {
        MipPyramid::max_level_for_extent(self.extent(), self.tile_size())
    }

    /// Level for a view zoom (`05` §8.5).
    #[must_use]
    pub fn select_mip_level(&self, zoom: f64) -> u8 {
        MipPyramid::select_level(zoom, self.max_mip_level())
    }

    /// Called from `write` after a level-0 mutation.
    pub(crate) fn invalidate_mips_above(&mut self, coord: TileCoord) {
        // Invalidate a useful chain even before extent has grown (early strokes).
        let max = self.max_mip_level().clamp(4, MAX_MIP_LEVEL_CAP);
        self.mips_mut().invalidate_above(coord, max);
    }

    /// Ensure `coord` is resident and return its pixels.
    ///
    /// Level 0 → [`TileStore::read`]. Higher levels generate from four parents via a
    /// premultiplied 2×2 box filter when missing or stale.
    ///
    /// # Errors
    ///
    /// Parent read failures, or level above [`MAX_MIP_LEVEL_CAP`].
    pub fn ensure_mip(&mut self, coord: TileCoord) -> PsyResult<Arc<TileData>> {
        if coord.level == 0 {
            let data = self.read(coord)?;
            return Ok(Arc::new(TileData {
                bytes: data.bytes.clone(),
            }));
        }
        if coord.level > MAX_MIP_LEVEL_CAP {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "mip level exceeds MAX_MIP_LEVEL_CAP",
            )
            .with_context("level", u32::from(coord.level)));
        }

        let fresh = {
            let mips = self.mips();
            matches!(
                mips.get(coord),
                Some(t) if t.data.is_some() && !mips.is_stale(coord)
            )
        };
        if !fresh {
            self.build_mip_tile(coord)?;
        }
        self.mips()
            .get(coord)
            .and_then(|t| t.data.as_ref())
            .map(Arc::clone)
            .ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "mip tile missing after build")
                    .with_context("col", coord.col)
                    .with_context("row", coord.row)
                    .with_context("level", u32::from(coord.level))
            })
    }

    fn build_mip_tile(&mut self, coord: TileCoord) -> PsyResult<()> {
        let parents = [
            TileCoord {
                col: coord.col * 2,
                row: coord.row * 2,
                level: coord.level - 1,
            },
            TileCoord {
                col: coord.col * 2 + 1,
                row: coord.row * 2,
                level: coord.level - 1,
            },
            TileCoord {
                col: coord.col * 2,
                row: coord.row * 2 + 1,
                level: coord.level - 1,
            },
            TileCoord {
                col: coord.col * 2 + 1,
                row: coord.row * 2 + 1,
                level: coord.level - 1,
            },
        ];

        let mut owned: [Box<[u8]>; 4] = [
            Box::from([]),
            Box::from([]),
            Box::from([]),
            Box::from([]),
        ];
        for (i, p) in parents.iter().enumerate() {
            let bytes = self.bytes_at_level(*p)?;
            if let Some(slot) = owned.get_mut(i) {
                *slot = bytes;
            }
        }

        let tile_size = self.tile_size();
        let channel_count = self.channel_count();
        let depth = self.depth();
        let bytes_per_tile = self.bytes_per_tile();
        let clock = self.clock();

        let out = downsample_box_2x2(
            [
                owned[0].as_ref(),
                owned[1].as_ref(),
                owned[2].as_ref(),
                owned[3].as_ref(),
            ],
            tile_size,
            channel_count,
            depth,
            bytes_per_tile,
        )?;

        let tile = Tile {
            coord,
            state: TileState::Resident,
            data: Some(Arc::new(TileData { bytes: out })),
            scratch: None,
            last_use: clock,
            pinned: false,
        };
        self.mips_mut().insert(tile);
        Ok(())
    }

    fn bytes_at_level(&mut self, coord: TileCoord) -> PsyResult<Box<[u8]>> {
        if coord.level == 0 {
            let data = self.read(coord)?;
            return Ok(data.bytes.clone());
        }
        let arc = self.ensure_mip(coord)?;
        Ok(arc.bytes.clone())
    }
}

/// Four parent tiles → one child tile, same `tile_size`.
fn downsample_box_2x2(
    parents: [&[u8]; 4],
    tile_size: u16,
    channel_count: u8,
    depth: BitDepth,
    bytes_per_tile: usize,
) -> PsyResult<Box<[u8]>> {
    let t = tile_size as usize;
    let stride = SolidPixel::stride(channel_count, depth);
    if stride == 0 {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            "zero sample stride",
        ));
    }
    for (i, p) in parents.iter().enumerate() {
        if p.len() != bytes_per_tile {
            return Err(PsyError::new(
                PsyErrorCode::Internal,
                "parent tile byte length mismatch",
            )
            .with_context("parent", i as u32)
            .with_context("got", p.len() as u32)
            .with_context("expected", bytes_per_tile as u32));
        }
    }

    let mut out = vec![0u8; bytes_per_tile].into_boxed_slice();
    for y in 0..t {
        for x in 0..t {
            let fx = x * 2;
            let fy = y * 2;
            let samples = four_fine_samples(parents, t, stride, fx, fy);
            let out_i = (y * t + x) * stride;
            average_sample(&samples, stride, channel_count, depth, &mut out, out_i);
        }
    }
    Ok(out)
}

fn four_fine_samples(parents: [&[u8]; 4], t: usize, stride: usize, fx: usize, fy: usize) -> [[u8; 16]; 4] {
    let mut out = [[0u8; 16]; 4];
    let coords = [(fx, fy), (fx + 1, fy), (fx, fy + 1), (fx + 1, fy + 1)];
    for (i, (x, y)) in coords.iter().enumerate() {
        let pcol = (*x / t).min(1);
        let prow = (*y / t).min(1);
        let pi = prow * 2 + pcol;
        let lx = *x % t;
        let ly = *y % t;
        let off = (ly * t + lx) * stride;
        if let Some(src) = parents.get(pi).and_then(|p| p.get(off..off + stride)) {
            let n = stride.min(16);
            if let (Some(dst), Some(s)) = (out.get_mut(i).and_then(|o| o.get_mut(..n)), src.get(..n))
            {
                dst.copy_from_slice(s);
            }
        }
    }
    out
}

fn average_sample(
    samples: &[[u8; 16]; 4],
    stride: usize,
    channel_count: u8,
    depth: BitDepth,
    out: &mut [u8],
    out_i: usize,
) {
    if depth == BitDepth::U8 && channel_count == 4 && stride >= 4 {
        let mut accum = [0.0f32; 4];
        for s in samples {
            let a = f32::from(*s.get(3).unwrap_or(&0)) / 255.0;
            if let Some(slot) = accum.first_mut() {
                *slot += f32::from(*s.first().unwrap_or(&0)) / 255.0 * a;
            }
            if let Some(slot) = accum.get_mut(1) {
                *slot += f32::from(*s.get(1).unwrap_or(&0)) / 255.0 * a;
            }
            if let Some(slot) = accum.get_mut(2) {
                *slot += f32::from(*s.get(2).unwrap_or(&0)) / 255.0 * a;
            }
            if let Some(slot) = accum.get_mut(3) {
                *slot += a;
            }
        }
        for v in &mut accum {
            *v *= 0.25;
        }
        let a = *accum.get(3).unwrap_or(&0.0);
        let (r, g, b) = if a > 0.0 {
            (
                accum.first().copied().unwrap_or(0.0) / a,
                accum.get(1).copied().unwrap_or(0.0) / a,
                accum.get(2).copied().unwrap_or(0.0) / a,
            )
        } else {
            (0.0, 0.0, 0.0)
        };
        if let Some(dst) = out.get_mut(out_i..out_i + 4) {
            let vals = [
                (r * 255.0).round().clamp(0.0, 255.0) as u8,
                (g * 255.0).round().clamp(0.0, 255.0) as u8,
                (b * 255.0).round().clamp(0.0, 255.0) as u8,
                (a * 255.0).round().clamp(0.0, 255.0) as u8,
            ];
            for (d, v) in dst.iter_mut().zip(vals.iter()) {
                *d = *v;
            }
        }
        return;
    }
    // Masks / multi-byte: plain box average per byte lane.
    for c in 0..stride.min(16) {
        let sum: u32 = samples
            .iter()
            .map(|s| u32::from(*s.get(c).unwrap_or(&0)))
            .sum();
        if let Some(slot) = out.get_mut(out_i + c) {
            *slot = (sum / 4) as u8;
        }
    }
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
    use crate::tiles::{TileStoreId, TileStoreSpec};

    #[test]
    fn select_level_matches_05_8_5_examples() {
        assert_eq!(MipPyramid::select_level(0.12, 6), 3);
        assert_eq!(MipPyramid::select_level(1.0, 6), 0);
        assert_eq!(MipPyramid::select_level(0.25, 6), 2);
        assert_eq!(MipPyramid::select_level(0.5, 6), 1);
        assert_eq!(MipPyramid::select_level(2.0, 6), 0);
    }

    #[test]
    fn max_level_for_6000x4000_at_128_is_six() {
        let big = DocRect {
            x: 0,
            y: 0,
            width: 6000,
            height: 4000,
        };
        assert_eq!(MipPyramid::max_level_for_extent(big, 128), 6);
    }

    #[test]
    fn ensure_mip_averages_four_parents() {
        let mut s = TileStore::new(
            TileStoreId(1),
            TileStoreSpec {
                tile_size: 64,
                ..TileStoreSpec::default()
            },
        )
        .unwrap();
        let red = [255u8, 0, 0, 255];
        let blue = [0u8, 0, 255, 255];
        for (col, row, colour) in [
            (0i32, 0i32, red),
            (1, 0, red),
            (0, 1, blue),
            (1, 1, blue),
        ] {
            let c = TileCoord {
                col,
                row,
                level: 0,
            };
            let bytes = s.write(c).unwrap();
            for px in bytes.chunks_mut(4) {
                px.copy_from_slice(&colour);
            }
        }
        let mip = TileCoord {
            col: 0,
            row: 0,
            level: 1,
        };
        let data = s.ensure_mip(mip).unwrap();
        assert_eq!(data.bytes.len(), s.bytes_per_tile());
        assert_eq!(&data.bytes[0..4], &red);
        let mid = 32 * 64 * 4;
        assert_eq!(&data.bytes[mid..mid + 4], &blue);

        // Write invalidates; re-ensure rebuilds.
        s.write(TileCoord {
            col: 0,
            row: 0,
            level: 0,
        })
        .unwrap()[0] = 10;
        let data2 = s.ensure_mip(mip).unwrap();
        assert_eq!(data2.bytes.len(), s.bytes_per_tile());
        // Top-left is no longer pure red after the write dirtied one parent.
        assert_ne!(&data2.bytes[0..4], &red);
    }

    #[test]
    fn select_mip_level_uses_store_extent() {
        let mut s = TileStore::new(
            TileStoreId(0),
            TileStoreSpec {
                tile_size: 128,
                ..TileStoreSpec::default()
            },
        )
        .unwrap();
        // Empty → max 0 → any zoom selects 0.
        assert_eq!(s.select_mip_level(0.12), 0);
        // Grow extent with many tiles so max_level > 0.
        for col in 0..50 {
            for row in 0..40 {
                let _ = s.write(TileCoord {
                    col,
                    row,
                    level: 0,
                });
            }
        }
        assert!(s.max_mip_level() >= 5);
        assert_eq!(s.select_mip_level(0.12), 3.min(s.max_mip_level()));
    }
}