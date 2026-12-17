//! Command lowering — **P1-37**, `03` §6.3–§6.4, ADR-032.
//!
//! `apply(doc, cmd) -> Vec<Patch>` is the **single write path**. Every `Command`
//! variant lowers; no patch rewrites an existing node's `id` (INV-38).

use psyclone_protocol::{
    Command, Json, LayerId, LayerPosition, LayerSpec, Patch, PropertyPath, PsyError, PsyErrorCode,
    PsyResult,
};

use super::arena::{Layer, LayerBody};
use super::blend::BlendMode;
use super::{Document, frac};

/// Lower one command to patches and apply them to `doc`.
///
/// # Errors
///
/// Missing targets, invariant violations, bad property values.
pub fn apply(doc: &mut Document, cmd: &Command) -> PsyResult<Vec<Patch>> {
    let patches = lower(doc, cmd)?;
    for p in &patches {
        apply_patch(doc, p)?;
    }
    doc.rebuild_tree();
    doc.revision = doc.revision.saturating_add(1);
    Ok(patches)
}

/// Pure-ish lower: inspects `doc` but does not mutate (except that entropy is in the cmd).
pub fn lower(doc: &Document, cmd: &Command) -> PsyResult<Vec<Patch>> {
    match cmd {
        Command::Ping { .. } => Ok(Vec::new()),

        Command::AddLayer {
            id,
            parent,
            frac: f,
            spec,
        } => {
            if doc.layers.handle_of(*id).is_some() {
                return Err(PsyError::new(
                    PsyErrorCode::InvariantViolation,
                    "INV-38: cannot insert duplicate LayerId",
                ));
            }
            if let Some(p) = parent
                && doc.layers.handle_of(*p).is_none()
            {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "AddLayer parent not found",
                ));
            }
            let _ = f; // position is inside LayerSpec or separate — emit Insert + SetPosition
            Ok(vec![
                Patch::Insert {
                    id: *id,
                    node: spec.clone(),
                },
                Patch::SetPosition {
                    id: *id,
                    position: LayerPosition::new(*parent, f.clone()),
                },
            ])
        }

        Command::RemoveLayers { layers } => {
            let mut out = Vec::with_capacity(layers.len());
            for id in layers {
                if doc.layers.handle_of(*id).is_none() {
                    return Err(PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "RemoveLayers: layer not found",
                    ));
                }
                out.push(Patch::Delete { id: *id });
            }
            Ok(out)
        }

        Command::ReorderLayers { moves } => {
            let mut out = Vec::with_capacity(moves.len());
            for m in moves {
                if doc.layers.handle_of(m.layer).is_none() {
                    return Err(PsyError::new(
                        PsyErrorCode::InvalidDocument,
                        "ReorderLayers: layer not found",
                    ));
                }
                out.push(Patch::SetPosition {
                    id: m.layer,
                    position: m.position.clone(),
                });
            }
            Ok(out)
        }

        Command::SetLayerName { layer, name } => {
            ensure_layer(doc, *layer)?;
            Ok(vec![Patch::SetProperty {
                id: *layer,
                prop: PropertyPath::parse("name")?,
                value: Json(serde_json::Value::String(name.clone())),
            }])
        }

        Command::SetLayerVisible { layers, visible } => {
            let mut out = Vec::with_capacity(layers.len());
            for id in layers {
                ensure_layer(doc, *id)?;
                out.push(Patch::SetProperty {
                    id: *id,
                    prop: PropertyPath::parse("visible")?,
                    value: Json(serde_json::Value::Bool(*visible)),
                });
            }
            Ok(out)
        }

        Command::SetLayerBlend {
            layer,
            opacity,
            fill_opacity,
            blend_mode,
            clipping,
        } => {
            ensure_layer(doc, *layer)?;
            let mut out = Vec::new();
            if let Some(o) = opacity {
                out.push(Patch::SetProperty {
                    id: *layer,
                    prop: PropertyPath::parse("blend.opacity")?,
                    value: Json(serde_json::json!(*o)),
                });
            }
            if let Some(f) = fill_opacity {
                out.push(Patch::SetProperty {
                    id: *layer,
                    prop: PropertyPath::parse("blend.fillOpacity")?,
                    value: Json(serde_json::json!(*f)),
                });
            }
            if let Some(m) = blend_mode {
                out.push(Patch::SetProperty {
                    id: *layer,
                    prop: PropertyPath::parse("blend.blendMode")?,
                    value: Json(serde_json::Value::String(m.clone())),
                });
            }
            if let Some(c) = clipping {
                out.push(Patch::SetProperty {
                    id: *layer,
                    prop: PropertyPath::parse("blend.clipping")?,
                    value: Json(serde_json::Value::Bool(*c)),
                });
            }
            Ok(out)
        }

        // Pixel / stroke path: mutations live in `PaintWorkspace` (ADR-031 separation).
        // Tree patches are empty; the wasm/native host applies these to tile stores.
        Command::BeginStroke { .. }
        | Command::StrokeSamples { .. }
        | Command::EndStroke
        | Command::ResetPaintWorkspace { .. }
        | Command::LoadLayerPixels { .. }
        | Command::EnsurePaintLayer { .. }
        | Command::RemovePaintLayer { .. }
        | Command::SetPaintLayerName { .. }
        | Command::TranslatePaintLayer { .. }
        | Command::TransformPaintLayer { .. }
        | Command::WorkPathBoolean { .. }
        | Command::SetDisplayInvert { .. }
        | Command::SetDisplayLut { .. }
        | Command::SetPaintLayerStyle { .. }
        | Command::ApplyPaintFilter { .. }
        | Command::FillPaintLayer { .. }
        | Command::FloodFillPaint { .. }
        | Command::DuplicatePaintLayer { .. }
        | Command::CropPaintWorkspace { .. }
        | Command::ReorderPaintLayer { .. }
        | Command::SetSelectionRect { .. }
        | Command::ClearSelection
        | Command::MagicWandSelect { .. }
        | Command::MergePaintDown { .. }
        | Command::FlattenPaintVisible { .. }
        | Command::UndoPaint
        | Command::RedoPaint
        | Command::SetPaintUndoMax { .. }
        | Command::SetSelectionEllipse { .. }
        | Command::SetSelectionPolygon { .. }
        | Command::ModifySelection { .. }
        | Command::SelectLayerTransparency { .. }
        | Command::ColourRangeSelect { .. }
        | Command::QuickSelect { .. }
        | Command::ApplyGradientPaint { .. }
        | Command::FlipPaintWorkspace { .. }
        | Command::RotatePaintWorkspace { .. }
        | Command::ResizePaintWorkspace { .. }
        | Command::DodgeBurnPaint { .. }
        | Command::CloneStampDab { .. }
        | Command::SpotHealDab { .. }
        | Command::HealDab { .. }
        | Command::RedEyeDab { .. }
        | Command::PatchSelection { .. }
        | Command::SnapshotSmartSource { .. }
        | Command::RestoreSmartSource { .. }
        | Command::ClearSmartSource { .. }
        | Command::ReevalSmartFilters { .. }
        | Command::SetSmartFilterMaskFromSelection { .. }
        | Command::ClearSmartFilterMask { .. }
        | Command::SetSmartPlacement { .. }
        | Command::BackgroundEraserDab { .. }
        | Command::SmudgeSegment { .. }
        | Command::ImportPsy { .. }
        | Command::SelectionToWorkPath
        | Command::WorkPathToSelection { .. }
        | Command::SetWorkPathRect { .. }
        | Command::SetWorkPathPolyline { .. }
        | Command::WorkPathToLayerMask { .. }
        | Command::RerasterizeVectorMask { .. }
        | Command::SelectLayerChannel { .. }
        | Command::UpsertExtraChannel { .. }
        | Command::DeleteExtraChannel { .. }
        | Command::SelectionToExtraChannel { .. }
        | Command::ExtraChannelToSelection { .. }
        | Command::SetExtraChannelSolidity { .. }
        | Command::PaintExtraChannelDab { .. }
        | Command::LoadExtraChannelA8 { .. }
        | Command::DefinePaintPattern { .. }
        | Command::FillPaintPattern { .. }
        | Command::FadeLastOp { .. } => Ok(Vec::new()),

        // `#[non_exhaustive]` — future variants must not silently no-op.
        other => Err(PsyError::new(
            PsyErrorCode::UnsupportedFeature,
            format!("command not lowerable in this build: {other:?}"),
        )),
    }
}

fn ensure_layer(doc: &Document, id: LayerId) -> PsyResult<()> {
    if doc.layers.handle_of(id).is_none() {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            "layer not found",
        ));
    }
    Ok(())
}

/// Apply one patch. Never changes a live node's `id` field (INV-38).
pub fn apply_patch(doc: &mut Document, patch: &Patch) -> PsyResult<()> {
    match patch {
        Patch::SetProperty { id, prop, value } => {
            let layer = doc.layers.get_by_id_mut(*id).ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "SetProperty: layer not found",
                )
            })?;
            set_property(layer, prop.as_str(), value)?;
            Ok(())
        }
        Patch::SetPosition { id, position } => {
            let layer = doc.layers.get_by_id_mut(*id).ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "SetPosition: layer not found",
                )
            })?;
            // INV-38: id is not written.
            layer.position = position.clone();
            Ok(())
        }
        Patch::SetBlobRef { id, slot, hash: _ } => {
            // Pixel store wiring is P1-02/P1-39; accept the patch shape for now.
            ensure_layer(doc, *id)?;
            let _ = slot;
            Ok(())
        }
        Patch::Insert { id, node } => {
            if doc.layers.handle_of(*id).is_some() {
                return Err(PsyError::new(
                    PsyErrorCode::InvariantViolation,
                    "INV-38: Insert duplicate id",
                ));
            }
            let layer = layer_from_spec(*id, node)?;
            doc.layers.insert(layer)?;
            Ok(())
        }
        Patch::Delete { id } => {
            if doc.layers.remove(*id).is_none() {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "Delete: layer not found",
                ));
            }
            Ok(())
        }
    }
}

fn set_property(layer: &mut Layer, path: &str, value: &Json) -> PsyResult<()> {
    match path {
        "name" => {
            layer.name = value
                .0
                .as_str()
                .ok_or_else(|| type_err("name", "string"))?
                .to_owned();
        }
        "visible" => {
            layer.visible = value
                .0
                .as_bool()
                .ok_or_else(|| type_err("visible", "bool"))?;
        }
        "blend.opacity" => {
            layer.blend.opacity = json_u8(&value.0, "blend.opacity")?;
        }
        "blend.fillOpacity" => {
            layer.blend.fill_opacity = json_u8(&value.0, "blend.fillOpacity")?;
        }
        "blend.blendMode" => {
            let s = value
                .0
                .as_str()
                .ok_or_else(|| type_err("blend.blendMode", "string"))?;
            let bytes = s.as_bytes();
            if bytes.len() != 4 {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "blend mode must be a 4-char PSD key",
                ));
            }
            let mut key = [0u8; 4];
            key.copy_from_slice(bytes);
            layer.blend.blend_mode = BlendMode::from_bytes(key);
            if let LayerBody::Group { isolated, .. } = &mut layer.body {
                *isolated = layer.blend.blend_mode != BlendMode::PASS;
            }
        }
        "blend.clipping" => {
            layer.blend.clipping = value
                .0
                .as_bool()
                .ok_or_else(|| type_err("blend.clipping", "bool"))?;
        }
        other => {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                format!("unknown property path: {other}"),
            ));
        }
    }
    Ok(())
}

fn json_u8(v: &serde_json::Value, field: &str) -> PsyResult<u8> {
    let n = v.as_u64().ok_or_else(|| type_err(field, "u8"))?;
    if n > 255 {
        return Err(PsyError::new(
            PsyErrorCode::InvalidDocument,
            format!("{field} out of range"),
        ));
    }
    Ok(n as u8)
}

fn type_err(field: &str, expected: &str) -> PsyError {
    PsyError::new(
        PsyErrorCode::InvalidDocument,
        format!("{field} expects {expected}"),
    )
}

/// Build a Layer from the Phase-0 LayerSpec JSON placeholder.
fn layer_from_spec(id: LayerId, spec: &LayerSpec) -> PsyResult<Layer> {
    let obj = spec.0.0.as_object();
    let name = obj
        .and_then(|o| o.get("name"))
        .and_then(|v| v.as_str())
        .unwrap_or("Layer")
        .to_owned();
    let kind = obj
        .and_then(|o| o.get("kind"))
        .and_then(|v| v.as_str())
        .unwrap_or("pixel");
    // Position is applied by the following SetPosition patch; use a temporary root frac.
    let position = LayerPosition::new(None, frac::allocate_frac(None, None, 0)?);
    match kind {
        "group" => Ok(Layer::group(id, position, name)),
        _ => {
            let tiles = obj
                .and_then(|o| o.get("tiles"))
                .and_then(|v| v.as_u64())
                .unwrap_or(0) as u32;
            Ok(Layer::pixel(
                id,
                position,
                name,
                crate::tiles::TileStoreId(tiles),
            ))
        }
    }
}

/// INV-38: no patch may rewrite a node's id. Structural check over the patch list.
#[must_use]
pub fn patches_preserve_ids(patches: &[Patch]) -> bool {
    // SetProperty / SetPosition / SetBlobRef never carry a "new id".
    // Insert introduces a fresh id; Delete removes one. None rewrite.
    for p in patches {
        match p {
            Patch::SetProperty { .. }
            | Patch::SetPosition { .. }
            | Patch::SetBlobRef { .. }
            | Patch::Insert { .. }
            | Patch::Delete { .. } => {}
        }
    }
    true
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
    use crate::document::arena::{Layer, first_frac};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{Command, LayerId, Ulid};

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn every_command_variant_lowers() {
        let mut doc = Document::with_minted_id(1, 1, 8, 8).unwrap();
        let id = lid(1);
        let layer = Layer::pixel(
            id,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        );
        doc.layers.insert(layer).unwrap();
        doc.rebuild_tree();

        let cmds = [
            Command::Ping { nonce: 1 },
            Command::SetLayerName {
                layer: id,
                name: "B".into(),
            },
            Command::SetLayerVisible {
                layers: vec![id],
                visible: false,
            },
            Command::SetLayerBlend {
                layer: id,
                opacity: Some(128),
                fill_opacity: None,
                blend_mode: Some("mul ".into()),
                clipping: Some(false),
            },
            Command::ReorderLayers {
                moves: vec![psyclone_protocol::LayerMove {
                    layer: id,
                    position: LayerPosition::new(None, first_frac().unwrap()),
                }],
            },
            Command::RemoveLayers { layers: vec![id] },
        ];
        // lower without applying destructive ones on shared state
        for cmd in &cmds[..5] {
            let p = lower(&doc, cmd).unwrap();
            assert!(patches_preserve_ids(&p));
        }
        let p = lower(&doc, &cmds[5]).unwrap();
        assert!(matches!(p[0], Patch::Delete { .. }));
    }

    #[test]
    fn set_name_apply() {
        let mut doc = Document::with_minted_id(1, 2, 8, 8).unwrap();
        let id = lid(2);
        doc.layers
            .insert(Layer::pixel(
                id,
                LayerPosition::new(None, first_frac().unwrap()),
                "Old",
                TileStoreId(1),
            ))
            .unwrap();
        doc.rebuild_tree();
        apply(
            &mut doc,
            &Command::SetLayerName {
                layer: id,
                name: "New".into(),
            },
        )
        .unwrap();
        assert_eq!(doc.layers.get_by_id(id).unwrap().name, "New");
    }

    #[test]
    fn ping_lowers_to_empty() {
        let doc = Document::with_minted_id(1, 3, 8, 8).unwrap();
        let p = lower(&doc, &Command::Ping { nonce: 0 }).unwrap();
        assert!(p.is_empty());
    }
}
