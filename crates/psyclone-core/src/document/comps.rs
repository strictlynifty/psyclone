//! Layer comps model — **P6-14**.
//! Resource 1065 + per-layer `cmls` must be written together.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayerComp {
    pub id: u32,
    pub name: String,
    pub captured_visibility: bool,
    pub captured_position: bool,
    pub captured_appearance: bool,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pairing() {
        assert!(!write_pairing_complete(true, false));
        assert!(write_pairing_complete(true, true));
    }
}
