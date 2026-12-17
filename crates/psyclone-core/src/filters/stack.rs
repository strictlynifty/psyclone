//! Smart-filter stack — **P3-10**, `04` section 8.5, `05` section 12.3.
//!
//! Reorderable, per-filter toggle, re-openable params.
//! **One shared mask for the whole stack** — not one per filter.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use crate::document::BlendMode;
use crate::tiles::TileStoreId;
use psyclone_protocol::DocRect;

/// Stable filter instance id (string brand in the model; ULID or uuid in practice).
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct FilterId(pub String);

impl FilterId {
    #[must_use]
    pub fn new(s: impl Into<String>) -> Self {
        Self(s.into())
    }
}

/// One smart filter entry.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartFilter {
    pub id: FilterId,
    pub enabled: bool,
    /// e.g. `gaussianBlur`.
    pub filter_type: String,
    /// Opaque JSON params (re-openable).
    pub params: serde_json::Value,
    pub blend_mode: BlendMode,
    /// 0..=255.
    pub opacity: u8,
}

impl SmartFilter {
    #[must_use]
    pub fn new(
        id: impl Into<String>,
        filter_type: impl Into<String>,
        params: serde_json::Value,
    ) -> Self {
        Self {
            id: FilterId::new(id),
            enabled: true,
            filter_type: filter_type.into(),
            params,
            blend_mode: BlendMode::NORMAL,
            opacity: 255,
        }
    }
}

/// Shared grayscale mask for the whole stack.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartFilterMask {
    pub tiles: TileStoreId,
    pub bounds: DocRect,
    pub disabled: bool,
}

/// Smart filter stack — bottom-first order: `filters[0]` applies first.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartFilterStack {
    pub enabled: bool,
    pub filters: Vec<SmartFilter>,
    /// ONE shared mask for the entire stack.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mask: Option<SmartFilterMask>,
}

impl Default for SmartFilterStack {
    fn default() -> Self {
        Self {
            enabled: true,
            filters: Vec::new(),
            mask: None,
        }
    }
}

impl SmartFilterStack {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&mut self, f: SmartFilter) {
        self.filters.push(f);
    }

    /// Reorder: move index `from` to `to` (clamp).
    pub fn reorder(&mut self, from: usize, to: usize) {
        if from >= self.filters.len() {
            return;
        }
        let item = self.filters.remove(from);
        let to = to.min(self.filters.len());
        self.filters.insert(to, item);
    }

    pub fn set_enabled(&mut self, id: &FilterId, enabled: bool) -> bool {
        if let Some(f) = self.filters.iter_mut().find(|f| f.id == *id) {
            f.enabled = enabled;
            true
        } else {
            false
        }
    }

    pub fn update_params(&mut self, id: &FilterId, params: serde_json::Value) -> bool {
        if let Some(f) = self.filters.iter_mut().find(|f| f.id == *id) {
            f.params = params;
            true
        } else {
            false
        }
    }

    pub fn remove(&mut self, id: &FilterId) -> bool {
        let before = self.filters.len();
        self.filters.retain(|f| f.id != *id);
        self.filters.len() != before
    }

    /// Enabled filters in evaluation order (bottom-first).
    pub fn enabled_iter(&self) -> impl Iterator<Item = &SmartFilter> {
        self.filters.iter().filter(|f| f.enabled)
    }

    /// Cardinality invariant: at most one mask.
    #[must_use]
    pub fn mask_cardinality_ok(&self) -> bool {
        // Option is 0 or 1 by construction; this documents the invariant for tests.
        true
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.filters.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.filters.is_empty()
    }
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::indexing_slicing,
    clippy::panic
)]
mod tests {
    use super::*;

    #[test]
    fn reorder_and_toggle() {
        let mut s = SmartFilterStack::new();
        s.push(SmartFilter::new(
            "a",
            "gaussianBlur",
            serde_json::json!({"radius": 2}),
        ));
        s.push(SmartFilter::new(
            "b",
            "addNoise",
            serde_json::json!({"amount": 0.1}),
        ));
        s.push(SmartFilter::new("c", "unsharpMask", serde_json::json!({})));
        s.reorder(0, 2); // a moves to end
        assert_eq!(s.filters[0].id.0, "b");
        assert_eq!(s.filters[2].id.0, "a");
        assert!(s.set_enabled(&FilterId::new("b"), false));
        assert_eq!(s.enabled_iter().count(), 2);
    }

    #[test]
    fn reopen_params() {
        let mut s = SmartFilterStack::new();
        s.push(SmartFilter::new(
            "a",
            "gaussianBlur",
            serde_json::json!({"radius": 1}),
        ));
        assert!(s.update_params(&FilterId::new("a"), serde_json::json!({"radius": 5})));
        assert_eq!(s.filters[0].params["radius"], 5);
    }

    #[test]
    fn single_shared_mask() {
        let mut s = SmartFilterStack::new();
        s.mask = Some(SmartFilterMask {
            tiles: TileStoreId(1),
            bounds: DocRect::default(),
            disabled: false,
        });
        assert!(s.mask_cardinality_ok());
        assert!(s.mask.is_some());
        // Per-filter has no mask field — compile-time guarantee.
    }

    #[test]
    fn twelve_filter_stack_reorders() {
        let mut s = SmartFilterStack::new();
        for i in 0..12 {
            s.push(SmartFilter::new(
                format!("f{i}"),
                "gaussianBlur",
                serde_json::json!({"radius": i}),
            ));
        }
        assert_eq!(s.len(), 12);
        s.reorder(11, 0);
        assert_eq!(s.filters[0].id.0, "f11");
        // Re-open each
        for i in 0..12 {
            let id = s.filters[i].id.clone();
            let r = s.filters[i].params["radius"].clone();
            assert!(s.update_params(&id, serde_json::json!({"radius": r, "opened": true})));
        }
    }
}
