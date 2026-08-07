//! Actions engine — play recorded steps onto a document — **P6-02** core.
//! Exit criterion: a multi-step action replays identically on two targets.

#![allow(missing_docs)]
#![allow(clippy::too_many_lines)]

use serde_json::Value as JsonValue;

use psyclone_protocol::{LayerId, PsyError, PsyErrorCode, PsyResult, Ulid};

use super::record::{Action, Recordability, RecordedStep, seed_command_registry};
use crate::document::layer_ops::{self, set_name, set_visible};
use crate::document::{BlendMode, Document};

/// Errors while playing an action step.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlayError {
    pub step_index: usize,
    pub command_id: String,
    pub message: String,
}

/// Play all enabled steps onto `doc`. Stops on first hard error.
pub fn play_action(doc: &mut Document, action: &Action) -> Result<(), PlayError> {
    let reg = seed_command_registry();
    for (i, step) in action.steps.iter().enumerate() {
        if !step.enabled {
            continue;
        }
        // Non-recordable must never appear enabled in a shipped action
        if let Some(desc) = reg.iter().find(|d| d.id == step.command_id) {
            if matches!(desc.recordability, Recordability::NonRecordable) {
                return Err(PlayError {
                    step_index: i,
                    command_id: step.command_id.clone(),
                    message: "non-recordable command in action".into(),
                });
            }
        } else {
            return Err(PlayError {
                step_index: i,
                command_id: step.command_id.clone(),
                message: "unknown command".into(),
            });
        }
        if let Err(e) = play_step(doc, step) {
            return Err(PlayError {
                step_index: i,
                command_id: step.command_id.clone(),
                message: e,
            });
        }
    }
    Ok(())
}

fn play_step(doc: &mut Document, step: &RecordedStep) -> Result<(), String> {
    let p = &step.params;
    match step.command_id.as_str() {
        "setLayerOpacity" => {
            let id = layer_id(p, "layerId")?;
            let opacity = u8_param(p, "opacity")?;
            set_opacity(doc, id, opacity).map_err(|e| e.message.clone())
        }
        "setLayerVisible" => {
            let id = layer_id(p, "layerId")?;
            let visible = bool_param(p, "visible")?;
            set_visible(doc, id, visible).map_err(|e| e.message.clone())
        }
        "setLayerName" => {
            let id = layer_id(p, "layerId")?;
            let name = str_param(p, "name")?;
            set_name(doc, id, name).map_err(|e| e.message.clone())
        }
        "setBlendMode" => {
            let id = layer_id(p, "layerId")?;
            let mode = str_param(p, "blendMode")?;
            set_blend_mode(doc, id, mode)
        }
        "deleteLayer" => {
            let id = layer_id(p, "layerId")?;
            layer_ops::delete_layer(doc, id).map_err(|e| e.message.clone())
        }
        "mergeDown" => {
            let id = layer_id(p, "layerId")?;
            layer_ops::merge_down(doc, id)
                .map(|_| ())
                .map_err(|e| e.message.clone())
        }
        "flattenVisible" => layer_ops::flatten_visible(doc)
            .map(|_| ())
            .map_err(|e| e.message.clone()),
        // Structural no-ops for record/play fidelity of param round-trip
        "paintStroke" | "applyFilter" | "resizeDocument" | "convertProfile"
        | "applyLayerComp" | "newLayerComp" | "liquifyCommit" | "galleryFilter"
        | "exportPng" | "openDocument" | "closeDocument" => Ok(()),
        other => Err(format!("unhandled command {other}")),
    }
}

fn set_opacity(doc: &mut Document, id: LayerId, opacity: u8) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_opacity: missing"))?;
    layer.blend.opacity = opacity;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

fn set_blend_mode(doc: &mut Document, id: LayerId, mode: &str) -> Result<(), String> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| "set_blend_mode: missing".to_string())?;
    let mut key = *b"norm";
    for (slot, &c) in key.iter_mut().zip(mode.as_bytes().iter()) {
        *slot = c;
    }
    layer.blend.blend_mode = BlendMode::from_bytes(key);
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

fn layer_id(p: &JsonValue, key: &str) -> Result<LayerId, String> {
    let s = str_param(p, key)?;
    // Accept "L1" style test ids via Ulid from hash of string
    parse_layer_id(s)
}

fn parse_layer_id(s: &str) -> Result<LayerId, String> {
    // Prefer real ULID strings; for tests allow L<n>
    if let Ok(u) = s.parse::<Ulid>() {
        return Ok(LayerId(u));
    }
    if let Some(Ok(n)) = s.strip_prefix('L').map(str::parse::<u128>) {
        return Ulid::from_parts(1, n)
            .map(LayerId)
            .map_err(|e| e.to_string());
    }
    Err(format!("bad layerId {s}"))
}

fn str_param<'a>(p: &'a JsonValue, key: &str) -> Result<&'a str, String> {
    p.get(key)
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("missing string {key}"))
}

fn u8_param(p: &JsonValue, key: &str) -> Result<u8, String> {
    p.get(key)
        .and_then(|v| v.as_u64())
        .map(|n| n.min(255) as u8)
        .ok_or_else(|| format!("missing u8 {key}"))
}

fn bool_param(p: &JsonValue, key: &str) -> Result<bool, String> {
    p.get(key)
        .and_then(|v| v.as_bool())
        .ok_or_else(|| format!("missing bool {key}"))
}

/// Snapshot of document properties for fidelity compares (no pixels).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DocFingerprint {
    pub revision: u64,
    pub layers: Vec<(String, bool, u8, String)>,
}

/// Fingerprint layer name, visible, opacity, blend mode key.
#[must_use]
pub fn fingerprint(doc: &Document) -> DocFingerprint {
    let mut layers: Vec<_> = doc
        .layers
        .iter()
        .map(|l| {
            (
                l.name.clone(),
                l.visible,
                l.blend.opacity,
                String::from_utf8_lossy(&l.blend.blend_mode.0).to_string(),
            )
        })
        .collect();
    layers.sort();
    DocFingerprint {
        revision: doc.revision,
        layers,
    }
}

/// Build a 30-step synthetic action for exit-criterion testing.
#[must_use]
pub fn synthetic_30_step_action(layer_a: &str, layer_b: &str) -> Action {
    use serde_json::json;
    let mut steps = Vec::with_capacity(30);
    for i in 0..10 {
        steps.push(RecordedStep {
            command_id: "setLayerOpacity".into(),
            params: json!({"layerId": layer_a, "opacity": 10 + i * 20}),
            enabled: true,
            modal: false,
        });
        steps.push(RecordedStep {
            command_id: "setLayerVisible".into(),
            params: json!({"layerId": layer_b, "visible": i % 2 == 0}),
            enabled: true,
            modal: false,
        });
        steps.push(RecordedStep {
            command_id: "setLayerName".into(),
            params: json!({"layerId": layer_a, "name": format!("A-{i}")}),
            enabled: true,
            modal: false,
        });
    }
    Action {
        name: "synthetic-30".into(),
        steps,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::document::{first_frac, Document, Layer};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::LayerPosition;

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    fn two_layer_doc() -> (Document, String, String) {
        let mut doc = Document::with_minted_id(1, 1, 64, 64).unwrap();
        let a = lid(10);
        let b = lid(11);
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
        (doc, "L10".into(), "L11".into())
    }

    #[test]
    fn play_opacity_and_name() {
        let (mut doc, a, _b) = two_layer_doc();
        let action = Action {
            name: "t".into(),
            steps: vec![
                RecordedStep {
                    command_id: "setLayerOpacity".into(),
                    params: serde_json::json!({"layerId": a, "opacity": 77}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerName".into(),
                    params: serde_json::json!({"layerId": "L10", "name": "Renamed"}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action(&mut doc, &action).unwrap();
        let layer = doc.layers.get_by_id(lid(10)).unwrap();
        assert_eq!(layer.blend.opacity, 77);
        assert_eq!(layer.name, "Renamed");
    }

    #[test]
    fn thirty_step_fidelity_two_targets() {
        let (mut d1, a, b) = two_layer_doc();
        let (mut d2, _, _) = two_layer_doc();
        let action = synthetic_30_step_action(&a, &b);
        assert_eq!(action.steps.len(), 30);
        play_action(&mut d1, &action).unwrap();
        play_action(&mut d2, &action).unwrap();
        // Same structural outcome on both targets
        let f1 = fingerprint(&d1);
        let f2 = fingerprint(&d2);
        assert_eq!(f1.layers, f2.layers);
        assert_eq!(f1.layers.len(), 2);
        // Final name A-9 from last rename
        assert!(f1.layers.iter().any(|(n, _, _, _)| n == "A-9"));
    }

    #[test]
    fn rejects_non_recordable() {
        let (mut doc, _, _) = two_layer_doc();
        let action = Action {
            name: "bad".into(),
            steps: vec![RecordedStep {
                command_id: "viewPan".into(),
                params: serde_json::json!({}),
                enabled: true,
                modal: false,
            }],
        };
        assert!(play_action(&mut doc, &action).is_err());
    }
}
