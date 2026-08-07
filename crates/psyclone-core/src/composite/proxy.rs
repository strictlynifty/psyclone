//! Proxy Mode / Proxy View — **P5-08**, `08` §B.2.3, OQ-08-06.
//!
//! Gate 3: Proxy Mode (document-level reduced working resolution).
//! Gate 4: Proxy View (viewport badge when pinned set pressure is high).

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Document-level proxy state.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum ProxyMode {
    /// Full resolution authoring.
    #[default]
    Full,
    /// Working at half linear resolution (¼ pixels).
    Half,
    /// Working at quarter linear resolution (1/16 pixels).
    Quarter,
}

impl ProxyMode {
    /// Scale factor applied to document linear dimensions for working store.
    #[must_use]
    pub fn scale(self) -> f32 {
        match self {
            ProxyMode::Full => 1.0,
            ProxyMode::Half => 0.5,
            ProxyMode::Quarter => 0.25,
        }
    }

    /// True when any proxy is active.
    #[must_use]
    pub fn is_proxy(self) -> bool {
        !matches!(self, ProxyMode::Full)
    }
}

/// Viewport proxy-view engagement (ephemeral; not a document mode).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxyViewState {
    pub engaged: bool,
    /// pinned_bytes / budget (0..1+).
    pub pressure: f32,
    /// Threshold that triggered engagement (measured default 0.8).
    pub threshold: f32,
}

impl Default for ProxyViewState {
    fn default() -> Self {
        Self {
            engaged: false,
            pressure: 0.0,
            threshold: DEFAULT_PROXY_VIEW_THRESHOLD,
        }
    }
}

/// OQ-08-06 default until measured: engage when pinned_set > 0.8 × budget.
pub const DEFAULT_PROXY_VIEW_THRESHOLD: f32 = 0.8;

/// Evaluate Proxy View engagement from cache accounting.
#[must_use]
pub fn evaluate_proxy_view(pinned_bytes: u64, budget_bytes: u64, threshold: f32) -> ProxyViewState {
    let thr = threshold.clamp(0.05, 0.99);
    let pressure = if budget_bytes == 0 {
        1.0
    } else {
        pinned_bytes as f32 / budget_bytes as f32
    };
    ProxyViewState {
        engaged: pressure > thr,
        pressure,
        threshold: thr,
    }
}

/// Non-dismissable badge copy when proxy view is engaged.
#[must_use]
pub fn proxy_view_badge_text() -> &'static str {
    "Proxy View — viewport at reduced fidelity"
}

/// One-click full-resolution action label.
#[must_use]
pub fn full_resolution_action_label() -> &'static str {
    "Render this viewport at full resolution"
}

/// Suggest a Proxy Mode when opening a document that would exceed budget.
#[must_use]
pub fn suggest_proxy_mode(estimated_working_set: u64, budget: u64) -> ProxyMode {
    if budget == 0 {
        return ProxyMode::Quarter;
    }
    if estimated_working_set <= budget {
        ProxyMode::Full
    } else if estimated_working_set / 4 <= budget {
        ProxyMode::Half
    } else {
        ProxyMode::Quarter
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn engages_above_threshold() {
        let s = evaluate_proxy_view(900, 1000, 0.8);
        assert!(s.engaged);
        let s2 = evaluate_proxy_view(700, 1000, 0.8);
        assert!(!s2.engaged);
    }

    #[test]
    fn suggest_scales() {
        assert_eq!(suggest_proxy_mode(100, 1000), ProxyMode::Full);
        assert_eq!(suggest_proxy_mode(2000, 1000), ProxyMode::Half);
        assert_eq!(suggest_proxy_mode(10_000, 1000), ProxyMode::Quarter);
    }

    #[test]
    fn scale_factors() {
        assert!((ProxyMode::Half.scale() - 0.5).abs() < 1e-6);
        assert!(ProxyMode::Quarter.is_proxy());
    }
}
