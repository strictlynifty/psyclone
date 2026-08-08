//! Layer comps model — **P6-14**.
//! Resource 1065 + per-layer `cmls` must be written together.
//!
//! Action play captures / restores **visibility** (and optionally records position /
//! appearance flags). Pixel appearance still lives on the paint host.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use psyclone_protocol::LayerId;

use super::Document;

/// Per-layer saved state half of a comp (`cmls`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayerCompState {
    pub layer_id: LayerId,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub visible: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayerComp {
    pub id: u32,
    pub name: String,
    pub captured_visibility: bool,
    pub captured_position: bool,
    pub captured_appearance: bool,
    /// Per-layer states (write with resource 1065 or comps are inert).
    #[serde(default)]
    pub layer_states: Vec<LayerCompState>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayerComps {
    pub comps: Vec<LayerComp>,
    pub last_applied: Option<u32>,
}

/// Write pairing check: both global resource and per-layer cmls required.
#[must_use]
pub fn write_pairing_complete(has_resource_1065: bool, has_per_layer_cmls: bool) -> bool {
    has_resource_1065 && has_per_layer_cmls
}

/// Capture a new layer comp from the current document (visibility by default).
pub fn new_layer_comp(
    doc: &mut Document,
    name: &str,
    capture_visibility: bool,
    capture_position: bool,
    capture_appearance: bool,
) -> u32 {
    let id = doc
        .layer_comps
        .comps
        .iter()
        .map(|c| c.id)
        .max()
        .unwrap_or(0)
        .saturating_add(1);
    let mut layer_states = Vec::new();
    if capture_visibility {
        for layer in doc.layers.iter() {
            layer_states.push(LayerCompState {
                layer_id: layer.id,
                visible: Some(layer.visible),
            });
        }
    }
    doc.layer_comps.comps.push(LayerComp {
        id,
        name: name.to_string(),
        captured_visibility: capture_visibility,
        captured_position: capture_position,
        captured_appearance: capture_appearance,
        layer_states,
    });
    doc.revision = doc.revision.saturating_add(1);
    id
}

/// Apply a layer comp by id. Restores captured visibility when present.
pub fn apply_layer_comp(doc: &mut Document, comp_id: u32) -> Result<(), String> {
    let comp = doc
        .layer_comps
        .comps
        .iter()
        .find(|c| c.id == comp_id)
        .cloned()
        .ok_or_else(|| format!("unknown layer comp {comp_id}"))?;
    if comp.captured_visibility {
        for st in &comp.layer_states {
            if let Some(vis) = st.visible {
                if let Some(layer) = doc.layers.get_by_id_mut(st.layer_id) {
                    layer.visible = vis;
                }
            }
        }
    }
    doc.layer_comps.last_applied = Some(comp_id);
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Re-capture an existing comp's visibility from the live document (**P6-14** Update).
pub fn update_layer_comp(doc: &mut Document, comp_id: u32) -> Result<(), String> {
    let capture_vis = doc
        .layer_comps
        .comps
        .iter()
        .find(|c| c.id == comp_id)
        .map(|c| c.captured_visibility)
        .ok_or_else(|| format!("unknown layer comp {comp_id}"))?;
    let mut layer_states = Vec::new();
    if capture_vis {
        for layer in doc.layers.iter() {
            layer_states.push(LayerCompState {
                layer_id: layer.id,
                visible: Some(layer.visible),
            });
        }
    }
    let comp = doc
        .layer_comps
        .comps
        .iter_mut()
        .find(|c| c.id == comp_id)
        .ok_or_else(|| format!("unknown layer comp {comp_id}"))?;
    comp.layer_states = layer_states;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Delete a layer comp by id.
pub fn delete_layer_comp(doc: &mut Document, comp_id: u32) -> Result<(), String> {
    let before = doc.layer_comps.comps.len();
    doc.layer_comps.comps.retain(|c| c.id != comp_id);
    if doc.layer_comps.comps.len() == before {
        return Err(format!("unknown layer comp {comp_id}"));
    }
    if doc.layer_comps.last_applied == Some(comp_id) {
        doc.layer_comps.last_applied = None;
    }
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Resize document canvas (structural; tile stores are paint-host work).
pub fn resize_document_canvas(doc: &mut Document, width: i32, height: i32) -> Result<(), String> {
    if width < 1 || height < 1 {
        return Err("resizeDocument: dimensions must be ≥ 1".into());
    }
    doc.canvas.width = width;
    doc.canvas.height = height;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;
    use crate::document::{first_frac, Document, Layer};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{LayerId, LayerPosition, Ulid};

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn pairing() {
        assert!(!write_pairing_complete(true, false));
        assert!(write_pairing_complete(true, true));
    }

    #[test]
    fn new_and_apply_visibility() {
        let mut doc = Document::with_minted_id(1, 1, 32, 32).unwrap();
        let a = lid(1);
        let b = lid(2);
        doc.insert_layer(Layer::pixel(
            a,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        doc.insert_layer(Layer::pixel(
            b,
            LayerPosition::new(None, first_frac().unwrap()),
            "B",
            TileStoreId(2),
        ))
        .unwrap();
        doc.layers.get_by_id_mut(b).unwrap().visible = false;
        let id = new_layer_comp(&mut doc, "hide-b", true, false, false);
        // flip visibility then apply
        doc.layers.get_by_id_mut(b).unwrap().visible = true;
        apply_layer_comp(&mut doc, id).unwrap();
        assert!(!doc.layers.get_by_id(b).unwrap().visible);
        assert_eq!(doc.layer_comps.last_applied, Some(id));
    }

    #[test]
    fn update_and_delete_comp() {
        let mut doc = Document::with_minted_id(1, 3, 16, 16).unwrap();
        let a = lid(3);
        doc.insert_layer(Layer::pixel(
            a,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        let id = new_layer_comp(&mut doc, "c1", true, false, false);
        doc.layers.get_by_id_mut(a).unwrap().visible = false;
        update_layer_comp(&mut doc, id).unwrap();
        doc.layers.get_by_id_mut(a).unwrap().visible = true;
        apply_layer_comp(&mut doc, id).unwrap();
        assert!(!doc.layers.get_by_id(a).unwrap().visible);
        delete_layer_comp(&mut doc, id).unwrap();
        assert!(doc.layer_comps.comps.is_empty());
        assert!(doc.layer_comps.last_applied.is_none());
        assert!(delete_layer_comp(&mut doc, id).is_err());
    }

    #[test]
    fn resize_canvas() {
        let mut doc = Document::with_minted_id(1, 2, 64, 64).unwrap();
        resize_document_canvas(&mut doc, 200, 100).unwrap();
        assert_eq!(doc.canvas.width, 200);
        assert_eq!(doc.canvas.height, 100);
        assert!(resize_document_canvas(&mut doc, 0, 10).is_err());
    }
}
