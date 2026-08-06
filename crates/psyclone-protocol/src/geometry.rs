//! Coordinate and rectangle types.
//!
//! Spec: **Spine §6** ("Coordinates: `DocPoint` (document space), `ViewPoint` (CSS px),
//! `DevicePoint` (device px) — never bare `{x,y}`"; "All rects are
//! `{x, y, width, height}`, integer, document space, top-left origin") and
//! [`04-Document-Model.md` §2.3], which is the authority for these definitions.
//!
//! These are in the *protocol* crate rather than the core because they cross the
//! boundary in queries and change notifications, and `03` §2 puts the wire contract at
//! layer 1.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// Document space, sub-pixel. `f64` because path math and placed transforms need it.
/// (`04` §2.3.)
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct DocPoint {
    /// Document-space x.
    pub x: f64,
    /// Document-space y.
    pub y: f64,
}

/// CSS pixels. Present in the core only so the core can answer hit-test queries.
/// (`04` §2.3.)
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct ViewPoint {
    /// CSS-pixel x.
    pub x: f64,
    /// CSS-pixel y.
    pub y: f64,
}

/// Device (backing-store) pixels. `ViewPoint * devicePixelRatio`. (`04` §2.3.)
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct DevicePoint {
    /// Device-pixel x.
    pub x: f64,
    /// Device-pixel y.
    pub y: f64,
}

/// THE canonical rect. Integer, document space, top-left origin, y-down, half-open.
/// (Spine §6; `04` §2.3.)
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Default, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct DocRect {
    /// Left edge, inclusive.
    pub x: i32,
    /// Top edge, inclusive.
    pub y: i32,
    /// Width in document pixels. `<= 0` means empty.
    pub width: i32,
    /// Height in document pixels. `<= 0` means empty.
    pub height: i32,
}

impl DocRect {
    /// The right edge, exclusive (half-open).
    #[must_use]
    #[inline]
    pub const fn right(&self) -> i32 {
        self.x.saturating_add(self.width)
    }

    /// The bottom edge, exclusive (half-open).
    #[must_use]
    #[inline]
    pub const fn bottom(&self) -> i32 {
        self.y.saturating_add(self.height)
    }

    /// A rect with no area. Note that `04` §2.3 defines emptiness by extent, not by
    /// position, so `{0,0,0,0}` and `{5,5,-1,3}` are both empty.
    #[must_use]
    #[inline]
    pub const fn is_empty(&self) -> bool {
        self.width <= 0 || self.height <= 0
    }

    /// Smallest rect containing both. An empty operand is the identity.
    #[must_use]
    pub fn union(&self, other: &Self) -> Self {
        if self.is_empty() {
            return *other;
        }
        if other.is_empty() {
            return *self;
        }
        let x = self.x.min(other.x);
        let y = self.y.min(other.y);
        let right = self.right().max(other.right());
        let bottom = self.bottom().max(other.bottom());
        Self {
            x,
            y,
            width: right - x,
            height: bottom - y,
        }
    }

    /// Overlap, or an empty rect when they do not overlap.
    #[must_use]
    pub fn intersect(&self, other: &Self) -> Self {
        let x = self.x.max(other.x);
        let y = self.y.max(other.y);
        let right = self.right().min(other.right());
        let bottom = self.bottom().min(other.bottom());
        if right <= x || bottom <= y {
            return Self::default();
        }
        Self {
            x,
            y,
            width: right - x,
            height: bottom - y,
        }
    }

    /// Grow to the tile grid. **Never shrinks.** (`04` §2.3 `align_to_tiles`.)
    ///
    /// `tile_size` is passed in rather than read from a constant because Spine A1
    /// rule 1 makes it a **per-`TileStore` field**. CLAUDE.md §9: "a literal `128` in a
    /// loop bound, a tile-index computation, an atlas-packing routine or a `.psy`
    /// reader is a bug that stays invisible until it meets a document written at
    /// another size."
    #[must_use]
    pub fn align_to_tiles(&self, tile_size: u16) -> Self {
        if self.is_empty() {
            return Self::default();
        }
        let t = i32::from(tile_size);
        let x = self.x.div_euclid(t) * t;
        let y = self.y.div_euclid(t) * t;
        let right =
            self.right().div_euclid(t) * t + if self.right().rem_euclid(t) > 0 { t } else { 0 };
        let bottom = self.bottom().div_euclid(t) * t
            + if self.bottom().rem_euclid(t) > 0 {
                t
            } else {
                0
            };
        Self {
            x,
            y,
            width: right - x,
            height: bottom - y,
        }
    }
}

/// A tile address within one store: column, row, mip level. (`04` §2.3.)
///
/// `level` is `u8`, `0` = full resolution (Spine C2's lazy mip pyramid).
#[derive(
    Clone, Copy, Debug, PartialEq, Eq, Hash, Default, PartialOrd, Ord, Serialize, Deserialize, TS,
)]
#[ts(export_to = "generated/")]
pub struct TileCoord {
    /// Tile column. May be negative — the canvas is not the origin of the tile grid.
    pub col: i32,
    /// Tile row. May be negative.
    pub row: i32,
    /// Mip level, 0 = full resolution.
    pub level: u8,
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    fn r(x: i32, y: i32, w: i32, h: i32) -> DocRect {
        DocRect {
            x,
            y,
            width: w,
            height: h,
        }
    }

    #[test]
    fn union_with_empty_is_identity() {
        let a = r(3, 4, 10, 10);
        assert_eq!(a.union(&DocRect::default()), a);
        assert_eq!(DocRect::default().union(&a), a);
    }

    #[test]
    fn disjoint_intersect_is_empty() {
        assert!(r(0, 0, 4, 4).intersect(&r(100, 100, 4, 4)).is_empty());
    }

    /// Spine A1: alignment is parameterised by the *store's* tile size, and the same
    /// rect aligns differently at each permitted size. A hard-coded 128 would make
    /// this test pass at one size and silently corrupt at the others.
    #[test]
    fn align_to_tiles_grows_never_shrinks_at_every_permitted_size() {
        let rect = r(5, 5, 10, 10); // right/bottom = 15
        for size in [64u16, 128, 256, 512] {
            let a = rect.align_to_tiles(size);
            assert!(
                a.x <= rect.x && a.y <= rect.y,
                "size {size} shrank the origin"
            );
            assert!(
                a.right() >= rect.right() && a.bottom() >= rect.bottom(),
                "size {size} shrank the extent"
            );
            assert_eq!(a.x % i32::from(size), 0);
            assert_eq!(a.width % i32::from(size), 0);
        }
    }

    #[test]
    fn align_to_tiles_handles_negative_coordinates() {
        // Tile columns may be negative (04 §2.3); div_euclid, not integer division.
        let a = r(-5, -5, 3, 3).align_to_tiles(64);
        assert_eq!(a.x, -64);
        assert_eq!(a.y, -64);
        assert_eq!(a.right(), 0);
    }
}
