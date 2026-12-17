//! PSD export invalidation table — **P4-04**, `07` section 1.4 P1.d.
//!
//! Data-driven: which preserved features become stale after an edit kind.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Coarse edit classes that invalidate preserved PSD data.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EditKind {
    PixelPaint,
    LayerStructure,
    BlendParams,
    TypeEdit,
    VectorEdit,
    SmartObjectReplace,
    ColourProfile,
}

/// What gets marked stale / dropped on export preflight.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum InvalidationTarget {
    CompositeMerged,
    LayerPixels,
    TextEngineData,
    VectorMask,
    SmartFilters,
    ColourProof,
    UnknownTagged,
}

/// One rule: edit ⇒ targets invalidated.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct InvalidationRule {
    pub edit: EditKind,
    pub targets: Vec<InvalidationTarget>,
    pub user_message: String,
}

/// Static table (data, not hard-coded match sprawl in callers).
#[must_use]
pub fn invalidation_table() -> Vec<InvalidationRule> {
    vec![
        InvalidationRule {
            edit: EditKind::PixelPaint,
            targets: vec![
                InvalidationTarget::CompositeMerged,
                InvalidationTarget::LayerPixels,
            ],
            user_message: "Pixel edits invalidate the Photoshop composite and this layer's stored channel data."
                .into(),
        },
        InvalidationRule {
            edit: EditKind::LayerStructure,
            targets: vec![InvalidationTarget::CompositeMerged, InvalidationTarget::UnknownTagged],
            user_message: "Structural layer changes may drop unmodelled layer metadata."
                .into(),
        },
        InvalidationRule {
            edit: EditKind::TypeEdit,
            targets: vec![
                InvalidationTarget::TextEngineData,
                InvalidationTarget::CompositeMerged,
            ],
            user_message: "Type edits invalidate EngineData; Photoshop will re-render text."
                .into(),
        },
        InvalidationRule {
            edit: EditKind::VectorEdit,
            targets: vec![InvalidationTarget::VectorMask, InvalidationTarget::CompositeMerged],
            user_message: "Vector path edits invalidate vector mask payloads.".into(),
        },
        InvalidationRule {
            edit: EditKind::SmartObjectReplace,
            targets: vec![
                InvalidationTarget::SmartFilters,
                InvalidationTarget::CompositeMerged,
            ],
            user_message: "Replacing smart-object content invalidates smart filters.".into(),
        },
        InvalidationRule {
            edit: EditKind::ColourProfile,
            targets: vec![InvalidationTarget::ColourProof, InvalidationTarget::CompositeMerged],
            user_message: "Profile convert invalidates proofing setup and composite.".into(),
        },
        InvalidationRule {
            edit: EditKind::BlendParams,
            targets: vec![InvalidationTarget::CompositeMerged],
            user_message: "Blend/opacity changes invalidate the stored composite.".into(),
        },
    ]
}

/// Collect preflight messages for a set of edits.
#[must_use]
pub fn preflight_messages(edits: &[EditKind]) -> Vec<String> {
    let table = invalidation_table();
    let mut out = Vec::new();
    for e in edits {
        for rule in &table {
            if rule.edit == *e {
                out.push(rule.user_message.clone());
            }
        }
    }
    out.sort();
    out.dedup();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paint_warns_composite() {
        let m = preflight_messages(&[EditKind::PixelPaint]);
        assert!(!m.is_empty());
        assert!(m.iter().any(|s| s.contains("composite")));
    }

    #[test]
    fn table_covers_all_edit_kinds() {
        let table = invalidation_table();
        for e in [
            EditKind::PixelPaint,
            EditKind::LayerStructure,
            EditKind::BlendParams,
            EditKind::TypeEdit,
            EditKind::VectorEdit,
            EditKind::SmartObjectReplace,
            EditKind::ColourProfile,
        ] {
            assert!(table.iter().any(|r| r.edit == e));
        }
    }
}
