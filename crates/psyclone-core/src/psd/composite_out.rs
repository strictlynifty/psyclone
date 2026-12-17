//! Composite regeneration policy — **P4-15**, `07` section 2.6 / OQ-01-09.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// How we treat Photoshop's merged image (section 5 / resource 1057).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum MergedDataPolicy {
    /// Prefer our compositor output on export.
    #[default]
    RegenerateAlways,
    /// Keep merged bytes if `hasRealMergedData` and no pixel edits.
    KeepIfClean,
    /// Strip merged image (smaller files; Photoshop rebuilds).
    Strip,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CompositeOutDecision {
    pub write_merged: bool,
    pub reason: &'static str,
}

/// Decide whether to write a regenerated composite.
#[must_use]
pub fn decide_composite_out(
    policy: MergedDataPolicy,
    has_real_merged_data: Option<bool>,
    document_dirty_pixels: bool,
) -> CompositeOutDecision {
    match policy {
        MergedDataPolicy::RegenerateAlways => CompositeOutDecision {
            write_merged: true,
            reason: "policy regenerates composite from our compositor",
        },
        MergedDataPolicy::Strip => CompositeOutDecision {
            write_merged: false,
            reason: "policy strips merged image",
        },
        MergedDataPolicy::KeepIfClean => {
            if document_dirty_pixels {
                CompositeOutDecision {
                    write_merged: true,
                    reason: "pixels dirty — must regenerate",
                }
            } else if has_real_merged_data == Some(false) {
                CompositeOutDecision {
                    write_merged: true,
                    reason: "hasRealMergedData=false — regenerate",
                }
            } else {
                CompositeOutDecision {
                    write_merged: false,
                    reason: "clean document — keep existing merged if present",
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dirty_forces_regen_under_keep() {
        let d = decide_composite_out(MergedDataPolicy::KeepIfClean, Some(true), true);
        assert!(d.write_merged);
    }

    #[test]
    fn strip_never_writes() {
        let d = decide_composite_out(MergedDataPolicy::Strip, Some(true), false);
        assert!(!d.write_merged);
    }
}
