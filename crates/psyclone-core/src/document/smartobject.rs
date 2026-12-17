//! Smart objects (embedded) — **P3-09**, `04` section 8.5.
//!
//! Container layer body + source store; transform applies at render time.
//! Instancing: duplicate keeps the same source id until "New via Copy".

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use crate::filters::stack::SmartFilterStack;
use psyclone_protocol::{DocRect, DocumentId};

/// Content-addressed blob handle for embedded payloads (`.psy` `linked/` path).
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlobRef {
    /// Content hash hex or opaque id.
    pub hash: String,
    pub byte_len: u64,
}

/// Source of a smart object.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SmartObjectSource {
    Embedded {
        blob: BlobRef,
        file_name: String,
        file_type: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        child_document: Option<DocumentId>,
    },
    Linked {
        path: String,
        file_name: String,
        file_type: String,
        state: LinkedState,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LinkedState {
    Ok,
    Modified,
    Missing,
}

/// Four corner points (document space) — PSD `Trnf` 8 doubles.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct QuadTransform {
    pub tl: [f32; 2],
    pub tr: [f32; 2],
    pub br: [f32; 2],
    pub bl: [f32; 2],
}

impl QuadTransform {
    /// Axis-aligned rect placement.
    #[must_use]
    pub fn from_rect(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self {
            tl: [x, y],
            tr: [x + w, y],
            br: [x + w, y + h],
            bl: [x, y + h],
        }
    }

    /// Axis-aligned bounds of the four corners.
    #[must_use]
    pub fn bounds(&self) -> DocRect {
        let xs = [self.tl[0], self.tr[0], self.br[0], self.bl[0]];
        let ys = [self.tl[1], self.tr[1], self.br[1], self.bl[1]];
        let min_x = xs.iter().copied().fold(f32::INFINITY, f32::min);
        let max_x = xs.iter().copied().fold(f32::NEG_INFINITY, f32::max);
        let min_y = ys.iter().copied().fold(f32::INFINITY, f32::min);
        let max_y = ys.iter().copied().fold(f32::NEG_INFINITY, f32::max);
        DocRect {
            x: min_x.floor() as i32,
            y: min_y.floor() as i32,
            width: (max_x.ceil() - min_x.floor()).max(0.0) as i32,
            height: (max_y.ceil() - min_y.floor()).max(0.0) as i32,
        }
    }

    /// True when corners form an axis-aligned rectangle (no rotation/perspective).
    #[must_use]
    pub fn is_axis_aligned(&self) -> bool {
        (self.tl[1] - self.tr[1]).abs() < 1e-3
            && (self.bl[1] - self.br[1]).abs() < 1e-3
            && (self.tl[0] - self.bl[0]).abs() < 1e-3
            && (self.tr[0] - self.br[0]).abs() < 1e-3
    }
}

/// Smart object layer payload.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartObject {
    pub source: SmartObjectSource,
    pub transform: QuadTransform,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub non_affine: Option<QuadTransform>,
    pub source_width: u32,
    pub source_height: u32,
    /// ppi.
    pub resolution: f32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub crop: Option<DocRect>,
    pub filters: SmartFilterStack,
    /// PSD `Idnt` — shared across instances.
    pub identifier: String,
}

impl SmartObject {
    /// New embedded smart object filling `bounds` from a blob.
    #[must_use]
    pub fn embedded(
        identifier: impl Into<String>,
        blob: BlobRef,
        file_name: impl Into<String>,
        file_type: impl Into<String>,
        source_w: u32,
        source_h: u32,
        place: QuadTransform,
    ) -> Self {
        Self {
            source: SmartObjectSource::Embedded {
                blob,
                file_name: file_name.into(),
                file_type: file_type.into(),
                child_document: None,
            },
            transform: place,
            non_affine: None,
            source_width: source_w,
            source_height: source_h,
            resolution: 72.0,
            crop: None,
            filters: SmartFilterStack::default(),
            identifier: identifier.into(),
        }
    }

    /// Duplicate for instancing: **same** identifier and source (shared content).
    #[must_use]
    pub fn instance_clone(&self) -> Self {
        self.clone()
    }

    /// "New Smart Object via Copy" — new identifier, cloned blob ref (caller clones bytes).
    #[must_use]
    pub fn new_via_copy(&self, new_identifier: impl Into<String>, new_blob: BlobRef) -> Self {
        let mut s = self.clone();
        s.identifier = new_identifier.into();
        if let SmartObjectSource::Embedded {
            blob,
            file_name: _,
            file_type: _,
            child_document: _,
        } = &mut s.source
        {
            *blob = new_blob;
        }
        s
    }

    /// Map a unit square UV in source to document space via bilinear quad.
    #[must_use]
    pub fn map_uv(&self, u: f32, v: f32) -> [f32; 2] {
        let t = &self.transform;
        // Bilinear: (1-u)(1-v) tl + u(1-v) tr + u v br + (1-u) v bl
        let x = (1.0 - u) * (1.0 - v) * t.tl[0]
            + u * (1.0 - v) * t.tr[0]
            + u * v * t.br[0]
            + (1.0 - u) * v * t.bl[0];
        let y = (1.0 - u) * (1.0 - v) * t.tl[1]
            + u * (1.0 - v) * t.tr[1]
            + u * v * t.br[1]
            + (1.0 - u) * v * t.bl[1];
        [x, y]
    }
}

/// In-document table of smart-object sources keyed by identifier (link table).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct SmartObjectStore {
    pub entries: Vec<SmartObjectSourceEntry>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartObjectSourceEntry {
    pub identifier: String,
    pub source: SmartObjectSource,
    pub source_width: u32,
    pub source_height: u32,
}

impl SmartObjectStore {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn insert(&mut self, entry: SmartObjectSourceEntry) {
        if let Some(e) = self
            .entries
            .iter_mut()
            .find(|e| e.identifier == entry.identifier)
        {
            *e = entry;
        } else {
            self.entries.push(entry);
        }
    }

    #[must_use]
    pub fn get(&self, id: &str) -> Option<&SmartObjectSourceEntry> {
        self.entries.iter().find(|e| e.identifier == id)
    }

    /// Count layer instances that share `identifier` (caller supplies layer scan).
    #[must_use]
    pub fn entry_count(&self) -> usize {
        self.entries.len()
    }
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::indexing_slicing,
    clippy::panic
)]
mod tests {
    use super::*;

    #[test]
    fn instance_keeps_identifier() {
        let so = SmartObject::embedded(
            "id-1",
            BlobRef {
                hash: "abc".into(),
                byte_len: 10,
            },
            "a.psd",
            "8BPB",
            100,
            100,
            QuadTransform::from_rect(0.0, 0.0, 100.0, 100.0),
        );
        let inst = so.instance_clone();
        assert_eq!(inst.identifier, so.identifier);
    }

    #[test]
    fn new_via_copy_changes_id() {
        let so = SmartObject::embedded(
            "id-1",
            BlobRef {
                hash: "abc".into(),
                byte_len: 10,
            },
            "a.psd",
            "8BPB",
            100,
            100,
            QuadTransform::from_rect(0.0, 0.0, 50.0, 50.0),
        );
        let c = so.new_via_copy(
            "id-2",
            BlobRef {
                hash: "def".into(),
                byte_len: 10,
            },
        );
        assert_eq!(c.identifier, "id-2");
        assert_ne!(c.identifier, so.identifier);
    }

    #[test]
    fn map_uv_corners() {
        let so = SmartObject::embedded(
            "x",
            BlobRef {
                hash: "h".into(),
                byte_len: 1,
            },
            "f",
            "t",
            10,
            10,
            QuadTransform::from_rect(10.0, 20.0, 100.0, 200.0),
        );
        let p = so.map_uv(0.0, 0.0);
        assert!((p[0] - 10.0).abs() < 1e-4);
        assert!((p[1] - 20.0).abs() < 1e-4);
        let p2 = so.map_uv(1.0, 1.0);
        assert!((p2[0] - 110.0).abs() < 1e-4);
        assert!((p2[1] - 220.0).abs() < 1e-4);
    }

    #[test]
    fn store_upsert() {
        let mut st = SmartObjectStore::new();
        st.insert(SmartObjectSourceEntry {
            identifier: "a".into(),
            source: SmartObjectSource::Embedded {
                blob: BlobRef {
                    hash: "1".into(),
                    byte_len: 1,
                },
                file_name: "f".into(),
                file_type: "t".into(),
                child_document: None,
            },
            source_width: 1,
            source_height: 1,
        });
        st.insert(SmartObjectSourceEntry {
            identifier: "a".into(),
            source: SmartObjectSource::Embedded {
                blob: BlobRef {
                    hash: "2".into(),
                    byte_len: 2,
                },
                file_name: "f".into(),
                file_type: "t".into(),
                child_document: None,
            },
            source_width: 1,
            source_height: 1,
        });
        assert_eq!(st.entry_count(), 1);
        assert_eq!(
            match &st.get("a").unwrap().source {
                SmartObjectSource::Embedded { blob, .. } => blob.hash.as_str(),
                _ => "",
            },
            "2"
        );
    }
}
