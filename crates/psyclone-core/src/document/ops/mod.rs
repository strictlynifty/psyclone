//! Layer structural commands ΓÇö **P2-07**, `01` ┬º2.3.
//!
//! Locks, merge/flatten/arrange, colour labels. Commands lower to patches via
//! `apply` when wired; helpers here mutate the document model directly for now.

#![allow(missing_docs)]

use psyclone_protocol::{LayerId, PsyError, PsyErrorCode, PsyResult};

use crate::document::{Document, LayerBody};

/// Four lock flags (`01` ┬º2.3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct LockFlags {
    pub transparency: bool,
    pub image: bool,
    pub position: bool,
    pub all: bool,
}

/// Colour label 0ΓÇô7 (none + 7 colours).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct ColorLabel(pub u8);

impl ColorLabel {
    #[must_use]
    pub fn is_valid(self) -> bool {
        self.0 <= 7
    }
}

/// Set visibility for one layer.
pub fn set_visible(doc: &mut Document, id: LayerId, visible: bool) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_visible: layer not found"))?;
    layer.visible = visible;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Rename a layer.
pub fn set_name(doc: &mut Document, id: LayerId, name: impl Into<String>) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_name: layer not found"))?;
    layer.name = name.into();
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Delete a layer (and its descendants if a group ΓÇö children become roots for Phase 2 simplicity).
pub fn delete_layer(doc: &mut Document, id: LayerId) -> PsyResult<()> {
    let parent = doc
        .layers
        .get_by_id(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "delete_layer: layer not found"))?
        .position
        .parent;
    let child_ids: Vec<LayerId> = doc
        .layers
        .iter()
        .filter(|l| l.position.parent == Some(id))
        .map(|l| l.id)
        .collect();
    for cid in child_ids {
        if let Some(ch) = doc.layers.get_by_id_mut(cid) {
            ch.position.parent = parent;
        }
    }
    doc.layers.remove(id);
    doc.rebuild_tree();
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Merge down: require active layer and the one below (same parent, previous frac).
/// Phase 2 stub: deletes the active layer after copying its name onto the below layer.
pub fn merge_down(doc: &mut Document, active: LayerId) -> PsyResult<LayerId> {
    let siblings = sibling_ids(doc, active)?;
    let idx = siblings
        .iter()
        .position(|id| *id == active)
        .ok_or_else(|| PsyError::new(PsyErrorCode::InvalidDocument, "merge_down: not found"))?;
    if idx == 0 {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            "merge_down: nothing below",
        ));
    }
    let below = *siblings
        .get(idx - 1)
        .ok_or_else(|| PsyError::new(PsyErrorCode::InvalidDocument, "merge_down: nothing below"))?;
    // Pixel merge is compositor work; structural stub renames and deletes upper.
    let upper_name = doc
        .layers
        .get_by_id(active)
        .map(|l| l.name.clone())
        .unwrap_or_default();
    if let Some(b) = doc.layers.get_by_id_mut(below) {
        b.name = format!("{}+{}", b.name, upper_name);
    }
    delete_layer(doc, active)?;
    Ok(below)
}

/// Set document working bit depth (**P5-09**). Structural tag only on DocTree;
/// paint-host U16 stores / A6 RT formats are separate conversion work.
pub fn set_bit_depth(doc: &mut Document, depth: crate::tiles::BitDepth) -> PsyResult<()> {
    if doc.bit_depth == depth {
        return Ok(());
    }
    doc.bit_depth = depth;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Flatten visible pixel layers into the bottom-most root pixel layer; delete others.
pub fn flatten_visible(doc: &mut Document) -> PsyResult<LayerId> {
    let roots = doc.tree.roots.clone();
    if roots.is_empty() {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            "flatten: empty document",
        ));
    }
    let mut keep = None;
    for h in &roots {
        if let Some(l) = doc.layers.get(*h)
            && l.visible
            && matches!(l.body, LayerBody::Pixel { .. })
        {
            keep = Some(l.id);
            break;
        }
    }
    let keep_id = keep.ok_or_else(|| {
        PsyError::new(
            PsyErrorCode::InvalidDocument,
            "flatten: no visible pixel root",
        )
    })?;
    let to_remove: Vec<LayerId> = doc
        .layers
        .iter()
        .map(|l| l.id)
        .filter(|id| *id != keep_id)
        .collect();
    for id in to_remove {
        let _ = doc.layers.remove(id);
    }
    doc.rebuild_tree();
    doc.revision = doc.revision.saturating_add(1);
    Ok(keep_id)
}

fn sibling_ids(doc: &Document, id: LayerId) -> PsyResult<Vec<LayerId>> {
    let layer = doc
        .layers
        .get_by_id(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "layer not found"))?;
    let parent = layer.position.parent;
    let mut sibs: Vec<(String, LayerId)> = doc
        .layers
        .iter()
        .filter(|l| l.position.parent == parent)
        .map(|l| (l.position.frac.as_str().to_owned(), l.id))
        .collect();
    sibs.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(sibs.into_iter().map(|(_, id)| id).collect())
}

/// Move `id` one step among siblings (`toward_top` = higher z / later frac).
///
/// Swaps fractional keys with the adjacent sibling so INV-39 uniqueness holds.
/// No-op (Ok) when already at the edge.
pub fn reorder_layer(doc: &mut Document, id: LayerId, toward_top: bool) -> PsyResult<()> {
    let sibs = sibling_ids(doc, id)?;
    let idx = sibs
        .iter()
        .position(|s| *s == id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "reorder_layer: not found"))?;
    let j = if toward_top {
        idx.checked_add(1)
    } else {
        idx.checked_sub(1)
    };
    let Some(j) = j else {
        return Ok(());
    };
    if j >= sibs.len() {
        return Ok(());
    }
    let other = *sibs.get(j).ok_or_else(|| {
        PsyError::new(
            PsyErrorCode::InvalidDocument,
            "reorder_layer: sibling missing",
        )
    })?;
    // Swap fracs (clone first to avoid double-borrow).
    let frac_id = doc
        .layers
        .get_by_id(id)
        .map(|l| l.position.frac.clone())
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "reorder_layer: id gone"))?;
    let frac_other = doc
        .layers
        .get_by_id(other)
        .map(|l| l.position.frac.clone())
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "reorder_layer: other gone"))?;
    if let Some(l) = doc.layers.get_by_id_mut(id) {
        l.position.frac = frac_other;
    }
    if let Some(l) = doc.layers.get_by_id_mut(other) {
        l.position.frac = frac_id;
    }
    doc.rebuild_tree();
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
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
    use crate::document::Document;
    use crate::document::arena::{Layer, first_frac};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{LayerPosition, Ulid};

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn set_visible_toggles() {
        let mut doc = Document::with_minted_id(1, 1, 8, 8).unwrap();
        let id = lid(1);
        doc.insert_layer(Layer::pixel(
            id,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        set_visible(&mut doc, id, false).unwrap();
        assert!(!doc.layers.get_by_id(id).unwrap().visible);
    }

    #[test]
    fn delete_removes() {
        let mut doc = Document::with_minted_id(1, 2, 8, 8).unwrap();
        let id = lid(2);
        doc.insert_layer(Layer::pixel(
            id,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        delete_layer(&mut doc, id).unwrap();
        assert!(doc.layers.get_by_id(id).is_none());
    }

    #[test]
    fn set_bit_depth_tags_u16() {
        use crate::tiles::BitDepth;
        let mut doc = Document::with_minted_id(1, 3, 8, 8).unwrap();
        assert_eq!(doc.bit_depth, BitDepth::U8);
        set_bit_depth(&mut doc, BitDepth::U16).unwrap();
        assert_eq!(doc.bit_depth, BitDepth::U16);
        assert_eq!(
            crate::tiles::render_target_format(doc.bit_depth),
            "rgba32float"
        );
    }

    #[test]
    fn reorder_swaps_sibling_frac_order() {
        use psyclone_protocol::FracIndex;
        let mut doc = Document::with_minted_id(1, 4, 8, 8).unwrap();
        let a = lid(10);
        let b = lid(11);
        let f0 = first_frac().unwrap();
        let f1 = FracIndex::between(Some(&f0), None).unwrap();
        doc.insert_layer(Layer::pixel(
            a,
            LayerPosition::new(None, f0.clone()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        doc.insert_layer(Layer::pixel(
            b,
            LayerPosition::new(None, f1.clone()),
            "B",
            TileStoreId(2),
        ))
        .unwrap();
        let before = sibling_ids(&doc, a).unwrap();
        assert_eq!(before, vec![a, b]);
        reorder_layer(&mut doc, a, true).unwrap();
        let after = sibling_ids(&doc, a).unwrap();
        assert_eq!(after, vec![b, a]);
        // Edge no-op
        reorder_layer(&mut doc, a, true).unwrap();
        assert_eq!(sibling_ids(&doc, a).unwrap(), vec![b, a]);
    }
}

pub mod matting_cmds;
pub use matting_cmds::{
    ApplyImageMode, apply_image, apply_image_normal, create_layers_from_style_names, defringe_rgba,
    remove_matte_rgba, scale_effect_distance, scale_effect_params,
};
