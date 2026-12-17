//! `.psy` native format — **P2-33**, `04` §9, `07` §9.
//!
//! Content-addressed tile archive + JSON manifest. Phase 2 ships a minimal
//! version: manifest + raw tile blobs keyed by BLAKE3-like hex (simple FNV for now
//! until a hash crate is admitted — ADR-025).

#![allow(missing_docs)]

use std::collections::BTreeMap;

use psyclone_protocol::DocRect;
use serde::{Deserialize, Serialize};

use crate::document::Document;
use crate::tiles::BitDepth;

/// Manifest schema version.
pub const PSY_MANIFEST_VERSION: u32 = 1;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PsyManifest {
    pub format_version: u32,
    pub document_id: String,
    pub revision: u64,
    pub canvas: DocRect,
    pub color_mode: String,
    pub bit_depth: u8,
    pub color_space: String,
    pub title: String,
    pub resolution_ppi: f64,
    /// Layer records: id, name, parent, frac, blend, opacity, tiles hash.
    pub layers: Vec<PsyLayerEntry>,
    /// tileSize per store id.
    pub stores: Vec<PsyStoreEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PsyLayerEntry {
    pub id: String,
    pub name: String,
    pub parent: Option<String>,
    pub frac: String,
    pub visible: bool,
    pub opacity: u8,
    pub blend_mode: String,
    pub kind: String,
    pub tiles: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PsyStoreEntry {
    pub id: u32,
    pub tile_size: u16,
    pub depth: u8,
    /// content-hash → relative path in archive
    pub tiles: BTreeMap<String, String>,
}

/// In-memory archive before zip packaging.
#[derive(Debug, Clone, Default)]
pub struct PsyArchive {
    pub manifest: Option<PsyManifest>,
    /// path → bytes
    pub blobs: BTreeMap<String, Vec<u8>>,
}

/// FNV-1a 64 hex (placeholder content hash; swap for BLAKE3 under ADR-025).
#[must_use]
pub fn content_hash(bytes: &[u8]) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x1000_0000_01b3);
    }
    format!("{h:016x}")
}

/// Build a manifest from a live document (no pixel blobs yet).
#[must_use]
pub fn manifest_from_document(doc: &Document) -> PsyManifest {
    let layers: Vec<PsyLayerEntry> = doc
        .layers
        .iter()
        .map(|l| {
            let (kind, tiles) = match &l.body {
                crate::document::LayerBody::Pixel { tiles, .. } => ("pixel".into(), Some(tiles.0)),
                crate::document::LayerBody::Group { .. } => ("group".into(), None),
                crate::document::LayerBody::SmartObject { .. } => ("smartObject".into(), None),
            };
            PsyLayerEntry {
                id: l.id.0.to_string(),
                name: l.name.clone(),
                parent: l.position.parent.map(|p| p.0.to_string()),
                frac: l.position.frac.as_str().to_owned(),
                visible: l.visible,
                opacity: l.blend.opacity,
                blend_mode: String::from_utf8_lossy(&l.blend.blend_mode.0).into_owned(),
                kind,
                tiles,
            }
        })
        .collect();

    PsyManifest {
        format_version: PSY_MANIFEST_VERSION,
        document_id: doc.id.0.to_string(),
        revision: doc.revision,
        canvas: doc.canvas,
        color_mode: format!("{:?}", doc.color_mode),
        bit_depth: match doc.bit_depth {
            BitDepth::U8 => 8,
            BitDepth::U16 => 16,
            BitDepth::F32 => 32,
        },
        color_space: format!("{:?}", doc.color_space),
        title: doc.meta.title.clone(),
        resolution_ppi: doc.meta.resolution_ppi,
        layers,
        stores: Vec::new(),
    }
}

/// Serialize manifest JSON.
pub fn manifest_json(m: &PsyManifest) -> Result<String, serde_json::Error> {
    serde_json::to_string_pretty(m)
}

/// Parse manifest JSON.
pub fn parse_manifest(s: &str) -> Result<PsyManifest, serde_json::Error> {
    serde_json::from_str(s)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::document::Document;

    #[test]
    fn hash_stable() {
        assert_eq!(content_hash(b"abc"), content_hash(b"abc"));
        assert_ne!(content_hash(b"abc"), content_hash(b"abd"));
    }

    #[test]
    fn manifest_round_trip() {
        let doc = Document::with_minted_id(1, 1, 64, 64).unwrap();
        let m = manifest_from_document(&doc);
        let j = manifest_json(&m).unwrap();
        let m2 = parse_manifest(&j).unwrap();
        assert_eq!(m2.format_version, 1);
        assert_eq!(m2.canvas.width, 64);
    }
}
