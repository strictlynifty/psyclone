//! Committed selection mask — **P1-27**, `06` §3.1.
//!
//! 8-bit coverage, tiled via [`TileStoreId`]. Sparse absent tiles read as 0.
//! `null` selection ≠ empty mask (`06` §3.2).

use psyclone_protocol::DocRect;

use crate::tiles::TileStoreId;

/// Committed selection (`06` §3.1). Stored as `Option<SelectionState>` on the document:
/// `None` means "no selection" (whole layer is the target).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SelectionState {
    /// 1-channel u8 store. 0 = unselected, 255 = fully selected.
    pub mask: TileStoreId,
    /// Tile-aligned extent.
    pub bounds: DocRect,
    /// Exact bbox of coverage > 0; `None` means empty and should collapse to document `None`.
    pub tight_bounds: Option<DocRect>,
    /// True while a geometric source path would still be valid (path payload is Phase 3).
    pub source_path_valid: bool,
}

/// Alias used in some docs.
pub type Selection = SelectionState;

impl SelectionState {
    /// New selection covering `bounds` with the given mask store.
    #[must_use]
    pub fn new(mask: TileStoreId, bounds: DocRect) -> Self {
        Self {
            mask,
            bounds,
            tight_bounds: if bounds.width > 0 && bounds.height > 0 {
                Some(bounds)
            } else {
                None
            },
            source_path_valid: false,
        }
    }

    /// Select-all over the canvas rect (`06` §3.2).
    #[must_use]
    pub fn select_all(mask: TileStoreId, canvas: DocRect) -> Self {
        Self {
            mask,
            bounds: canvas,
            tight_bounds: Some(canvas),
            source_path_valid: true, // rectangular path of the canvas
        }
    }

    /// True when there is no positive coverage (should become document `None`).
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.tight_bounds.is_none()
            || self
                .tight_bounds
                .is_some_and(|b| b.width <= 0 || b.height <= 0)
    }

    /// Mark that a raster op wrote the mask — path is no longer authoritative.
    pub fn invalidate_path(&mut self) {
        self.source_path_valid = false;
    }
}

/// Combine mode for boolean selection ops (`06` §3.3). Evaluation is Phase 2 tools;
/// the enum is needed so the model can store the latched mode.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum CombineMode {
    #[default]
    New,
    Add,
    Subtract,
    Intersect,
    /// Photopea addition — adopted (`06` §3.3).
    Exclude,
}

/// Zadeh fuzzy ops on coverage samples in `[0,1]` (`06` §3.3).
#[must_use]
pub fn combine_coverage(mode: CombineMode, a: f32, b: f32) -> f32 {
    let a = a.clamp(0.0, 1.0);
    let b = b.clamp(0.0, 1.0);
    match mode {
        CombineMode::New => b,
        CombineMode::Add => a.max(b),
        CombineMode::Subtract => (a - b).max(0.0),
        CombineMode::Intersect => a.min(b),
        CombineMode::Exclude => (a - b).abs(),
    }
}

/// Inverse coverage over the canvas only (`06` §3.2): `m ← 1 − m`.
#[must_use]
pub fn inverse_coverage(m: f32) -> f32 {
    (1.0 - m.clamp(0.0, 1.0)).clamp(0.0, 1.0)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::tiles::TileStoreId;

    #[test]
    fn null_vs_empty() {
        let s = SelectionState::new(
            TileStoreId(1),
            DocRect {
                x: 0,
                y: 0,
                width: 0,
                height: 0,
            },
        );
        assert!(s.is_empty());
    }

    #[test]
    fn select_all_has_path() {
        let s = SelectionState::select_all(
            TileStoreId(1),
            DocRect {
                x: 0,
                y: 0,
                width: 100,
                height: 100,
            },
        );
        assert!(s.source_path_valid);
        assert!(!s.is_empty());
    }

    #[test]
    fn zadeh_ops() {
        assert!((combine_coverage(CombineMode::Add, 0.3, 0.7) - 0.7).abs() < 1e-6);
        assert!((combine_coverage(CombineMode::Intersect, 0.3, 0.7) - 0.3).abs() < 1e-6);
        assert!((combine_coverage(CombineMode::Subtract, 0.7, 0.3) - 0.4).abs() < 1e-6);
        assert!((combine_coverage(CombineMode::Exclude, 0.7, 0.3) - 0.4).abs() < 1e-6);
        assert!((inverse_coverage(0.25) - 0.75).abs() < 1e-6);
    }
}
