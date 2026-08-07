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

/// Seed registry of known commands (grows as commands land). CI audits completeness.
#[must_use]
pub fn seed_command_registry() -> Vec<CommandDescriptor> {
    vec![
        CommandDescriptor {
            id: "setLayerOpacity".into(),
            verb_noun: "SetLayerOpacity".into(),
            recordability: Recordability::Recordable,
            non_recordable_reason: None,
            param_keys: vec!["layerId".into(), "opacity".into()],
        },
        CommandDescriptor {
            id: "setLayerVisible".into(),
            verb_noun: "SetLayerVisible".into(),
            recordability: Recordability::Recordable,
            non_recordable_reason: None,
            param_keys: vec!["layerId".into(), "visible".into()],
        },
        CommandDescriptor {
            id: "setLayerName".into(),
            verb_noun: "SetLayerName".into(),
            recordability: Recordability::Recordable,
            non_recordable_reason: None,
            param_keys: vec!["layerId".into(), "name".into()],
        },
        CommandDescriptor {
            id: "deleteLayer".into(),
            verb_noun: "DeleteLayer".into(),
            recordability: Recordability::Recordable,
            non_recordable_reason: None,
            param_keys: vec!["layerId".into()],
        },
        CommandDescriptor {
            id: "paintStroke".into(),
            verb_noun: "PaintStroke".into(),
            recordability: Recordability::Recordable,
            non_recordable_reason: None,
            param_keys: vec!["layerId".into(), "dabs".into()],
        },
        CommandDescriptor {
            id: "viewPan".into(),
            verb_noun: "ViewPan".into(),
            recordability: Recordability::NonRecordable,
            non_recordable_reason: Some("viewport navigation is session UI, not document state".into()),
            param_keys: vec![],
        },
        CommandDescriptor {
            id: "toolSwitch".into(),
            verb_noun: "ToolSwitch".into(),
            recordability: Recordability::NonRecordable,
            non_recordable_reason: Some("tool selection is UI chrome, not a document command".into()),
            param_keys: vec![],
        },
    ]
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
}
