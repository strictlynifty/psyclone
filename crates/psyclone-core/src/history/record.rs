//! Command recordability — **P6-01**, ADR-007, `01` §10.
//!
//! Every recordable command serialises parameters losslessly and replays on a
//! different target document. Non-recordable commands are explicit + reasoned.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

/// Whether a command may appear in Actions / scripts.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Recordability {
    /// Fully serialisable and replayable.
    Recordable,
    /// Explicitly excluded from Actions (reason required).
    NonRecordable,
}

/// One command descriptor in the registry audit.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommandDescriptor {
    pub id: String,
    pub verb_noun: String,
    pub recordability: Recordability,
    /// Required when NonRecordable.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub non_recordable_reason: Option<String>,
    /// JSON Schema-ish parameter shape (keys only for scaffold).
    pub param_keys: Vec<String>,
}

/// A recorded step ready for replay.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordedStep {
    pub command_id: String,
    pub params: JsonValue,
    pub enabled: bool,
    /// Modal-dialog column (Photoshop Actions parity).
    pub modal: bool,
}

/// Validate that params contain every required key (adversarial: extra keys allowed).
#[must_use]
pub fn params_complete(desc: &CommandDescriptor, params: &JsonValue) -> bool {
    let Some(obj) = params.as_object() else {
        return desc.param_keys.is_empty();
    };
    desc.param_keys.iter().all(|k| obj.contains_key(k))
}

/// Replay is lossless when serialise → deserialise is identity on params.
#[must_use]
pub fn params_roundtrip_identity(params: &JsonValue) -> bool {
    match serde_json::to_string(params).and_then(|s| serde_json::from_str::<JsonValue>(&s)) {
        Ok(back) => back == *params,
        Err(_) => false,
    }
}

fn rec(id: &str, verb: &str, keys: &[&str]) -> CommandDescriptor {
    CommandDescriptor {
        id: id.into(),
        verb_noun: verb.into(),
        recordability: Recordability::Recordable,
        non_recordable_reason: None,
        param_keys: keys.iter().map(|s| (*s).to_string()).collect(),
    }
}

fn non_rec(id: &str, verb: &str, reason: &str) -> CommandDescriptor {
    CommandDescriptor {
        id: id.into(),
        verb_noun: verb.into(),
        recordability: Recordability::NonRecordable,
        non_recordable_reason: Some(reason.into()),
        param_keys: vec![],
    }
}

/// Seed registry of known commands (grows as commands land). CI audits completeness.
#[must_use]
pub fn seed_command_registry() -> Vec<CommandDescriptor> {
    vec![
        rec("setLayerOpacity", "SetLayerOpacity", &["layerId", "opacity"]),
        rec(
            "setLayerFillOpacity",
            "SetLayerFillOpacity",
            &["layerId", "fillOpacity"],
        ),
        rec(
            "setLayerClipping",
            "SetLayerClipping",
            &["layerId", "clipping"],
        ),
        rec("setLayerVisible", "SetLayerVisible", &["layerId", "visible"]),
        rec("setLayerName", "SetLayerName", &["layerId", "name"]),
        rec("deleteLayer", "DeleteLayer", &["layerId"]),
        rec("mergeDown", "MergeDown", &["layerId"]),
        rec(
            "reorderLayer",
            "ReorderLayer",
            &["layerId", "towardTop"],
        ),
        rec("flattenVisible", "FlattenVisible", &[]),
        rec(
            "setLayerLocked",
            "SetLayerLocked",
            &["layerId", "locked"],
        ),
        rec(
            "translateLayer",
            "TranslateLayer",
            &["layerId", "dx", "dy"],
        ),
        rec(
            "setLayerColorLabel",
            "SetLayerColorLabel",
            &["layerId", "colorLabel"],
        ),
        rec(
            "setSmartPlacement",
            "SetSmartPlacement",
            &["layerId", "x", "y", "width", "height"],
        ),
        rec("newLayer", "NewLayer", &["layerId", "name"]),
        rec("newGroup", "NewGroup", &["groupId", "name"]),
        rec(
            "fillLayer",
            "FillLayer",
            &["layerId", "r", "g", "b", "a"],
        ),
        rec(
            "floodFill",
            "FloodFill",
            &["layerId", "x", "y", "r", "g", "b", "a", "tolerance"],
        ),
        rec(
            "cropDocument",
            "CropDocument",
            &["x", "y", "width", "height"],
        ),
        rec(
            "flipDocument",
            "FlipDocument",
            &["horizontal", "vertical"],
        ),
        rec("rotateDocument", "RotateDocument", &["quarters"]),
        rec(
            "flipLayer",
            "FlipLayer",
            &["layerId", "horizontal", "vertical"],
        ),
        rec(
            "clearLayerRect",
            "ClearLayerRect",
            &["layerId", "x", "y", "width", "height"],
        ),
        rec("selectAll", "SelectAll", &[]),
        rec("deselect", "Deselect", &[]),
        rec(
            "selectRect",
            "SelectRect",
            &["x", "y", "width", "height"],
        ),
        rec("selectInverse", "SelectInverse", &[]),
        rec(
            "selectModify",
            "SelectModify",
            &["op", "param"],
        ),
        rec(
            "selectMagicWand",
            "SelectMagicWand",
            &["layerId", "x", "y", "tolerance"],
        ),
        rec(
            "selectTransparency",
            "SelectTransparency",
            &["layerId"],
        ),
        rec(
            "selectEllipse",
            "SelectEllipse",
            &["x", "y", "width", "height"],
        ),
        rec(
            "selectPolygon",
            "SelectPolygon",
            &["coords"],
        ),
        rec("addLayerMask", "AddLayerMask", &["layerId"]),
        rec("revealAllLayerMask", "RevealAllLayerMask", &["layerId"]),
        rec("hideAllLayerMask", "HideAllLayerMask", &["layerId"]),
        rec("applyLayerMask", "ApplyLayerMask", &["layerId"]),
        rec("deleteLayerMask", "DeleteLayerMask", &["layerId"]),
        rec(
            "applyGradient",
            "ApplyGradient",
            &["layerId", "x0", "y0", "x1", "y1"],
        ),
        rec(
            "strokeSelection",
            "StrokeSelection",
            &["layerId", "x", "y", "width", "height", "strokeWidth", "r", "g", "b"],
        ),
        rec(
            "transformLayer",
            "TransformLayer",
            &["layerId", "x", "y", "width", "height"],
        ),
        rec("selectionToWorkPath", "SelectionToWorkPath", &[]),
        rec(
            "workPathToSelection",
            "WorkPathToSelection",
            &["soft"],
        ),
        rec(
            "setWorkPathRect",
            "SetWorkPathRect",
            &["x", "y", "width", "height"],
        ),
        rec(
            "setWorkPathPolyline",
            "SetWorkPathPolyline",
            &["coords"],
        ),
        rec("fadeLastOp", "FadeLastOp", &["amount"]),
        rec(
            "selectQuick",
            "SelectQuick",
            &["layerId", "x", "y", "fuzziness", "radius"],
        ),
        rec(
            "selectColourRange",
            "SelectColourRange",
            &["layerId", "r", "g", "b", "fuzziness"],
        ),
        rec(
            "workPathBoolean",
            "WorkPathBoolean",
            &["otherCoords", "booleanOp"],
        ),
        rec(
            "selectLayerChannel",
            "SelectLayerChannel",
            &["layerId", "channel"],
        ),
        rec(
            "patchSelection",
            "PatchSelection",
            &["layerId", "offX", "offY"],
        ),
        rec(
            "setGlobalLight",
            "SetGlobalLight",
            &["angleDeg", "altitudeDeg"],
        ),
        rec(
            "fillPaintPattern",
            "FillPaintPattern",
            &["layerId", "patternId", "x", "y", "width", "height"],
        ),
        rec(
            "setLayerStyle",
            "SetLayerStyle",
            &["layerId", "effect", "enabled"],
        ),
        rec(
            "rasterizeLayerStyle",
            "RasterizeLayerStyle",
            &["layerId"],
        ),
        rec(
            "selectionToExtraChannel",
            "SelectionToExtraChannel",
            &["channelId", "name", "kind"],
        ),
        rec(
            "extraChannelToSelection",
            "ExtraChannelToSelection",
            &["channelId"],
        ),
        rec(
            "cloneStamp",
            "CloneStamp",
            &["layerId", "dabs"],
        ),
        rec(
            "healBrush",
            "HealBrush",
            &["layerId", "dabs"],
        ),
        rec(
            "spotHeal",
            "SpotHeal",
            &["layerId", "dabs"],
        ),
        rec(
            "smudge",
            "Smudge",
            &["layerId", "x0", "y0", "x1", "y1", "radius", "strength"],
        ),
        rec(
            "redEye",
            "RedEye",
            &["layerId", "dabs"],
        ),
        rec(
            "backgroundEraser",
            "BackgroundEraser",
            &["layerId", "dabs"],
        ),
        rec(
            "dodgeBurn",
            "DodgeBurn",
            &["layerId", "burn", "amount"],
        ),
        rec(
            "definePaintPattern",
            "DefinePaintPattern",
            &["patternId", "name", "tileWidth", "tileHeight", "rgbaB64"],
        ),
        rec(
            "snapshotSmartSource",
            "SnapshotSmartSource",
            &["layerId"],
        ),
        rec(
            "clearSmartSource",
            "ClearSmartSource",
            &["layerId"],
        ),
        rec(
            "restoreSmartSource",
            "RestoreSmartSource",
            &["layerId"],
        ),
        rec(
            "reevalSmartFilters",
            "ReevalSmartFilters",
            &["layerId", "filters"],
        ),
        rec(
            "setSmartFilterMask",
            "SetSmartFilterMask",
            &["layerId"],
        ),
        rec(
            "clearSmartFilterMask",
            "ClearSmartFilterMask",
            &["layerId"],
        ),
        rec("paintStroke", "PaintStroke", &["layerId", "dabs"]),
        rec("setBlendMode", "SetBlendMode", &["layerId", "blendMode"]),
        rec("applyFilter", "ApplyFilter", &["layerId", "filterId", "params"]),
        rec("resizeDocument", "ResizeDocument", &["width", "height", "mode"]),
        rec("convertProfile", "ConvertProfile", &["profileId", "intent"]),
        rec("applyLayerComp", "ApplyLayerComp", &["compId"]),
        rec("newLayerComp", "NewLayerComp", &["name", "flags"]),
        rec("liquifyCommit", "LiquifyCommit", &["layerId", "mesh"]),
        rec("galleryFilter", "GalleryFilter", &["layerId", "filter", "amount"]),
        rec("exportPng", "ExportPng", &["path"]),
        rec("exportJpeg", "ExportJpeg", &["path", "quality"]),
        rec("exportTiff", "ExportTiff", &["path"]),
        rec("openDocument", "OpenDocument", &["path"]),
        rec("closeDocument", "CloseDocument", &["documentId"]),
        rec("duplicateLayer", "DuplicateLayer", &["layerId"]),
        rec("newArtboard", "NewArtboard", &["id", "name", "bounds"]),
        rec(
            "setArtboardMembership",
            "SetArtboardMembership",
            &["layerId", "artboardId"],
        ),
        rec(
            "setLayerMaskParams",
            "SetLayerMaskParams",
            &["layerId"],
        ),
        non_rec(
            "viewPan",
            "ViewPan",
            "viewport navigation is session UI, not document state",
        ),
        non_rec(
            "viewZoom",
            "ViewZoom",
            "viewport zoom is session UI, not document state",
        ),
        non_rec(
            "toolSwitch",
            "ToolSwitch",
            "tool selection is UI chrome, not a document command",
        ),
        non_rec(
            "openPreferences",
            "OpenPreferences",
            "preferences dialog is app chrome",
        ),
        non_rec(
            "toggleHud",
            "ToggleHud",
            "performance HUD is developer chrome",
        ),
        non_rec(
            "viewProofColors",
            "ViewProofColors",
            "soft-proof toggle is display chrome (P6-19), not document history",
        ),
        non_rec(
            "viewGamutWarning",
            "ViewGamutWarning",
            "gamut warning is display chrome (P6-19)",
        ),
        non_rec(
            "viewSimulatePaperWhite",
            "ViewSimulatePaperWhite",
            "paper white simulation is display chrome (P6-19)",
        ),
        non_rec(
            "openBatchDialog",
            "OpenBatchDialog",
            "Batch dialog is automate chrome; file ops record separately",
        ),
        non_rec(
            "openVariablesDialog",
            "OpenVariablesDialog",
            "Variables dialog is automate chrome",
        ),
    ]
}

/// An Action: ordered steps with enable/modal flags.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Action {
    pub name: String,
    pub steps: Vec<RecordedStep>,
}

impl Action {
    /// Enabled steps only, for play.
    #[must_use]
    pub fn playable_steps(&self) -> Vec<&RecordedStep> {
        self.steps.iter().filter(|s| s.enabled).collect()
    }

    /// Validate every enabled step against the registry.
    pub fn validate_against(&self, reg: &[CommandDescriptor]) -> Vec<String> {
        let mut errs = Vec::new();
        for s in self.playable_steps() {
            let Some(desc) = reg.iter().find(|d| d.id == s.command_id) else {
                errs.push(format!("unknown command {}", s.command_id));
                continue;
            };
            if matches!(desc.recordability, Recordability::NonRecordable) {
                errs.push(format!("{} is non-recordable", s.command_id));
                continue;
            }
            if !params_complete(desc, &s.params) {
                errs.push(format!("{} missing params", s.command_id));
            }
            if !params_roundtrip_identity(&s.params) {
                errs.push(format!("{} params not JSON-stable", s.command_id));
            }
        }
        errs
    }
}

/// Audit: every NonRecordable has a reason; every Recordable has stable id.
#[must_use]
pub fn audit_registry(regs: &[CommandDescriptor]) -> Vec<String> {
    let mut errs = Vec::new();
    let mut seen = std::collections::BTreeSet::new();
    for d in regs {
        if !seen.insert(d.id.clone()) {
            errs.push(format!("duplicate command id {}", d.id));
        }
        if d.id.is_empty() || d.verb_noun.is_empty() {
            errs.push("empty id or verb_noun".into());
        }
        match d.recordability {
            Recordability::NonRecordable => {
                if d.non_recordable_reason.as_ref().map(|s| s.is_empty()).unwrap_or(true) {
                    errs.push(format!("{} non-recordable without reason", d.id));
                }
            }
            Recordability::Recordable => {
                if d.non_recordable_reason.is_some() {
                    errs.push(format!("{} recordable but has reason field", d.id));
                }
            }
        }
    }
    errs
}

/// Generate markdown report for CI (exit criterion 4).
#[must_use]
pub fn registry_report_markdown(regs: &[CommandDescriptor]) -> String {
    let mut s = String::from("# Command recordability report\n\n");
    s.push_str("| ID | VerbNoun | Recordable | Reason |\n|---|---|---|---|\n");
    for d in regs {
        let rec = matches!(d.recordability, Recordability::Recordable);
        let reason = d.non_recordable_reason.as_deref().unwrap_or("—");
        s.push_str(&format!(
            "| {} | {} | {} | {} |\n",
            d.id,
            d.verb_noun,
            if rec { "yes" } else { "no" },
            reason
        ));
    }
    s
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn seed_audits_clean() {
        let r = seed_command_registry();
        assert!(audit_registry(&r).is_empty(), "{:?}", audit_registry(&r));
    }

    #[test]
    fn params_require_keys() {
        let reg = seed_command_registry();
        let Some(d) = reg.first() else {
            panic!("seed non-empty");
        };
        assert!(!params_complete(d, &json!({})));
        assert!(params_complete(
            d,
            &json!({"layerId": "L1", "opacity": 128})
        ));
    }

    #[test]
    fn roundtrip_identity() {
        let p = json!({"layerId": "x", "opacity": 200});
        assert!(params_roundtrip_identity(&p));
    }

    #[test]
    fn report_lists_all() {
        let md = registry_report_markdown(&seed_command_registry());
        assert!(md.contains("setLayerOpacity"));
        assert!(md.contains("viewPan"));
    }

    #[test]
    fn non_recordable_needs_reason() {
        let bad = vec![CommandDescriptor {
            id: "x".into(),
            verb_noun: "X".into(),
            recordability: Recordability::NonRecordable,
            non_recordable_reason: None,
            param_keys: vec![],
        }];
        assert!(!audit_registry(&bad).is_empty());
    }

    #[test]
    fn action_validates_playable() {
        let reg = seed_command_registry();
        let action = Action {
            name: "demo".into(),
            steps: vec![
                RecordedStep {
                    command_id: "setLayerOpacity".into(),
                    params: json!({"layerId": "L1", "opacity": 200}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "viewPan".into(),
                    params: json!({}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        let errs = action.validate_against(&reg);
        assert!(errs.iter().any(|e| e.contains("non-recordable")));
    }

    #[test]
    fn action_skips_disabled() {
        let reg = seed_command_registry();
        let action = Action {
            name: "demo".into(),
            steps: vec![RecordedStep {
                command_id: "viewPan".into(),
                params: json!({}),
                enabled: false,
                modal: false,
            }],
        };
        assert!(action.validate_against(&reg).is_empty());
    }
}
