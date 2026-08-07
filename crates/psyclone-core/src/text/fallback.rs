//! Font fallback chain — **P3-16** (ours; no fontdb/cosmic-text).
//!
//! Resolves a codepoint to a font id from an ordered family list.
//! OS enumeration is host-side (`packages/platform`); this module is pure policy.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Host-provided face with a coverage bitmap or range list.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FontFaceInfo {
    pub id: String,
    pub family: String,
    /// Inclusive Unicode ranges this face claims.
    pub ranges: Vec<(u32, u32)>,
}

impl FontFaceInfo {
    #[must_use]
    pub fn covers(&self, cp: u32) -> bool {
        self.ranges.iter().any(|&(a, b)| cp >= a && cp <= b)
    }
}

/// Ordered fallback list: first match wins.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct FallbackChain {
    pub faces: Vec<FontFaceInfo>,
}

impl FallbackChain {
    #[must_use]
    pub fn new(faces: Vec<FontFaceInfo>) -> Self {
        Self { faces }
    }

    /// Resolve preferred face for a codepoint; `None` if no face covers it (tofu).
    #[must_use]
    pub fn resolve(&self, cp: u32) -> Option<&FontFaceInfo> {
        self.faces.iter().find(|f| f.covers(cp))
    }

    /// True when every codepoint in `text` resolves (zero tofu).
    #[must_use]
    pub fn covers_text(&self, text: &str) -> bool {
        text.chars().all(|c| self.resolve(c as u32).is_some())
    }

    /// Per-cluster face assignment for a string.
    #[must_use]
    pub fn assign(&self, text: &str) -> Vec<(char, Option<String>)> {
        text.chars()
            .map(|c| (c, self.resolve(c as u32).map(|f| f.id.clone())))
            .collect()
    }
}

/// Default Latin + emoji + CJK placeholder ranges (hosts replace with real faces).
#[must_use]
pub fn default_policy_faces() -> Vec<FontFaceInfo> {
    vec![
        FontFaceInfo {
            id: "latin".into(),
            family: "sans-serif".into(),
            ranges: vec![(0x0000, 0x024F), (0x2000, 0x206F)],
        },
        FontFaceInfo {
            id: "emoji".into(),
            family: "emoji".into(),
            ranges: vec![(0x1F300, 0x1FAFF), (0x2600, 0x27BF)],
        },
        FontFaceInfo {
            id: "cjk".into(),
            family: "sans-cjk".into(),
            ranges: vec![(0x4E00, 0x9FFF), (0x3400, 0x4DBF), (0x3000, 0x303F)],
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn latin_and_cjk_resolve() {
        let chain = FallbackChain::new(default_policy_faces());
        assert_eq!(chain.resolve('A' as u32).map(|f| f.id.as_str()), Some("latin"));
        assert_eq!(chain.resolve('中' as u32).map(|f| f.id.as_str()), Some("cjk"));
        assert!(chain.covers_text("Hi中"));
    }

    #[test]
    fn missing_is_tofu() {
        let chain = FallbackChain::new(vec![FontFaceInfo {
            id: "latin".into(),
            family: "sans".into(),
            ranges: vec![(0x0000, 0x007F)],
        }]);
        assert!(!chain.covers_text("中"));
        assert!(chain.resolve('中' as u32).is_none());
    }
}