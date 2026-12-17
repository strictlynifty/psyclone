//! Quick Mask — **P2-18**, `06` §3.11.
//!
//! Temporary paint-into-selection mode. Colour overlay is UI; model is an 8-bit mask.

#![allow(missing_docs)]

use crate::tiles::TileStoreId;

/// Quick Mask session state (committed selection still lives on Document).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuickMask {
    pub active: bool,
    /// Working mask store (same shape as SelectionState.mask).
    pub mask: TileStoreId,
    /// Colour overlay tint (UI): default ruby.
    pub color_rgba: [u8; 4],
    pub color_indicates: ColorIndicates,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum ColorIndicates {
    #[default]
    MaskedAreas,
    SelectedAreas,
}

impl QuickMask {
    #[must_use]
    pub fn new(mask: TileStoreId) -> Self {
        Self {
            active: false,
            mask,
            color_rgba: [255, 0, 0, 128],
            color_indicates: ColorIndicates::MaskedAreas,
        }
    }

    pub fn enter(&mut self) {
        self.active = true;
    }

    pub fn exit(&mut self) {
        self.active = false;
    }
}

/// Save selection to a named alpha-channel slot (document-level).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AlphaChannel {
    pub name: String,
    pub mask: TileStoreId,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enter_exit() {
        let mut q = QuickMask::new(TileStoreId(1));
        q.enter();
        assert!(q.active);
        q.exit();
        assert!(!q.active);
    }
}
