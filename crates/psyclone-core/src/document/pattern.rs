//! Pattern store + Define Pattern — **P3-30**, `04` pattern table.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use serde::{Deserialize, Serialize};

use crate::tiles::TileStoreId;
use psyclone_protocol::DocRect;

/// Pattern identity (PSD name+id).
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatternId {
    pub id: String,
    pub name: String,
}

/// One pattern definition: tile-backed grayscale or RGBA.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatternDef {
    pub id: PatternId,
    pub width: u32,
    pub height: u32,
    /// Optional tile store for large patterns; small ones may use `rgba`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tiles: Option<TileStoreId>,
    /// Flat RGBA8 when pattern is small enough to embed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rgba: Option<Vec<u8>>,
    pub bounds: DocRect,
}

/// Document pattern table.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct PatternStore {
    pub patterns: Vec<PatternDef>,
}

impl PatternStore {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Define Pattern: insert or replace by id.
    ///
    /// Re-defining moves the entry to the end so "last defined" (Pattern Overlay
    /// default) matches the most recently applied pattern.
    pub fn define(&mut self, def: PatternDef) {
        self.patterns.retain(|p| p.id.id != def.id.id);
        self.patterns.push(def);
    }

    #[must_use]
    pub fn get(&self, id: &str) -> Option<&PatternDef> {
        self.patterns.iter().find(|p| p.id.id == id)
    }

    pub fn remove(&mut self, id: &str) -> bool {
        let n = self.patterns.len();
        self.patterns.retain(|p| p.id.id != id);
        self.patterns.len() != n
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.patterns.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.patterns.is_empty()
    }
}

/// Sample pattern at document point with optional scale/offset (tile wrap).
#[must_use]
pub fn sample_pattern_rgba(
    def: &PatternDef,
    x: f32,
    y: f32,
    scale: f32,
) -> [u8; 4] {
    let Some(rgba) = def.rgba.as_ref() else {
        return [0, 0, 0, 0];
    };
    if def.width == 0 || def.height == 0 {
        return [0, 0, 0, 0];
    }
    let s = scale.max(1e-6);
    let u = (x / s).rem_euclid(def.width as f32);
    let v = (y / s).rem_euclid(def.height as f32);
    let ix = (u.floor() as u32).min(def.width - 1);
    let iy = (v.floor() as u32).min(def.height - 1);
    let o = ((iy * def.width + ix) * 4) as usize;
    if o + 3 >= rgba.len() {
        return [0, 0, 0, 0];
    }
    [rgba[o], rgba[o + 1], rgba[o + 2], rgba[o + 3]]
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn redefine_moves_to_end() {
        let mut store = PatternStore::new();
        store.define(PatternDef {
            id: PatternId {
                id: "a".into(),
                name: "A".into(),
            },
            width: 1,
            height: 1,
            tiles: None,
            rgba: Some(vec![1, 0, 0, 255]),
            bounds: DocRect {
                x: 0,
                y: 0,
                width: 1,
                height: 1,
            },
        });
        store.define(PatternDef {
            id: PatternId {
                id: "b".into(),
                name: "B".into(),
            },
            width: 1,
            height: 1,
            tiles: None,
            rgba: Some(vec![0, 1, 0, 255]),
            bounds: DocRect {
                x: 0,
                y: 0,
                width: 1,
                height: 1,
            },
        });
        assert_eq!(store.patterns.last().unwrap().id.id, "b");
        // Re-define A → becomes last for Pattern Overlay default.
        store.define(PatternDef {
            id: PatternId {
                id: "a".into(),
                name: "A2".into(),
            },
            width: 1,
            height: 1,
            tiles: None,
            rgba: Some(vec![0, 0, 1, 255]),
            bounds: DocRect {
                x: 0,
                y: 0,
                width: 1,
                height: 1,
            },
        });
        assert_eq!(store.patterns.len(), 2);
        assert_eq!(store.patterns.last().unwrap().id.id, "a");
        assert_eq!(store.patterns.last().unwrap().id.name, "A2");
    }

    #[test]
    fn define_and_sample() {
        let mut store = PatternStore::new();
        store.define(PatternDef {
            id: PatternId {
                id: "p1".into(),
                name: "Checker".into(),
            },
            width: 2,
            height: 1,
            tiles: None,
            rgba: Some(vec![255, 0, 0, 255, 0, 255, 0, 255]),
            bounds: DocRect {
                x: 0,
                y: 0,
                width: 2,
                height: 1,
            },
        });
        let p = store.get("p1").unwrap();
        assert_eq!(sample_pattern_rgba(p, 0.0, 0.0, 1.0)[0], 255);
        assert_eq!(sample_pattern_rgba(p, 1.0, 0.0, 1.0)[1], 255);
    }
}