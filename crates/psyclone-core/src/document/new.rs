//! New document — **P1-32**, `01` §1, `04` §3.
//!
//! Factory helpers for blank documents with DPI in the model.

use psyclone_protocol::{DocumentId, PsyResult, Ulid};

use super::{ColorMode, ColorSpace, Document, DocumentMeta};
use crate::tiles::BitDepth;

/// Parameters for a blank document.
#[derive(Debug, Clone)]
pub struct NewDocumentSpec {
    pub width: i32,
    pub height: i32,
    pub bit_depth: BitDepth,
    pub color_mode: ColorMode,
    pub color_space: ColorSpace,
    pub resolution_ppi: f64,
    pub title: String,
}

impl Default for NewDocumentSpec {
    fn default() -> Self {
        Self {
            width: 1920,
            height: 1080,
            bit_depth: BitDepth::U8,
            color_mode: ColorMode::Rgb,
            color_space: ColorSpace::Srgb,
            resolution_ppi: 72.0,
            title: "Untitled".into(),
        }
    }
}

/// Create a blank document from a minted id.
pub fn new_document(id: DocumentId, spec: &NewDocumentSpec) -> PsyResult<Document> {
    let mut doc = Document::new(id, spec.width, spec.height)?;
    doc.bit_depth = spec.bit_depth;
    doc.color_mode = spec.color_mode;
    doc.color_space = spec.color_space;
    doc.meta = DocumentMeta {
        title: spec.title.clone(),
        resolution_ppi: if spec.resolution_ppi > 0.0 {
            spec.resolution_ppi
        } else {
            72.0
        },
    };
    Ok(doc)
}

/// Convenience with explicit time/randomness for deterministic tests.
pub fn new_document_minted(
    timestamp_ms: u64,
    randomness: u128,
    spec: &NewDocumentSpec,
) -> PsyResult<Document> {
    let id = DocumentId(Ulid::from_parts(timestamp_ms, randomness)?);
    new_document(id, spec)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn blank_carries_dpi() {
        let spec = NewDocumentSpec {
            resolution_ppi: 300.0,
            title: "Poster".into(),
            ..NewDocumentSpec::default()
        };
        let doc = new_document_minted(1, 1, &spec).unwrap();
        assert_eq!(doc.meta.resolution_ppi, 300.0);
        assert_eq!(doc.meta.title, "Poster");
        assert_eq!(doc.canvas.width, 1920);
    }
}
