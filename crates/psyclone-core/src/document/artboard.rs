//! Artboards — **P6-15**. Top-level-only containers.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use psyclone_protocol::DocRect;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artboard {
    pub id: String,
    pub name: String,
    pub bounds: DocRect,
    pub background_rgba: [u8; 4],
    pub ruler_origin: [f32; 2],
}

impl Artboard {
    #[must_use]
    pub fn new(id: impl Into<String>, name: impl Into<String>, bounds: DocRect) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            bounds,
            background_rgba: [255, 255, 255, 255],
            ruler_origin: [0.0, 0.0],
        }
    }

    /// Artboards are top-level only — nesting is rejected.
    #[must_use]
    pub fn can_nest_inside_artboard() -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_nest() {
        assert!(!Artboard::can_nest_inside_artboard());
    }
}
