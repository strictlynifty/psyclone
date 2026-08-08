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

    /// LFA metrics for exit #6 (tofu rate over a string).
    #[must_use]
    pub fn metrics(&self, text: &str) -> FallbackMetrics {
        let mut total = 0u32;
        let mut tofu = 0u32;
        let mut by_face: std::collections::BTreeMap<String, u32> = std::collections::BTreeMap::new();
        for c in text.chars() {
            total += 1;
            match self.resolve(c as u32) {
                Some(f) => {
                    *by_face.entry(f.id.clone()).or_insert(0) += 1;
                }
                None => tofu += 1,
            }
        }
        FallbackMetrics {
            total_codepoints: total,
            tofu_count: tofu,
            tofu_rate: if total == 0 {
                0.0
            } else {
                f64::from(tofu) / f64::from(total)
            },
            zero_tofu: tofu == 0,
            hits_by_face: by_face,
        }
    }
}

/// Font-fallback metrics for a string (**P3-16 / exit #6**).
#[derive(Debug, Clone, PartialEq)]
pub struct FallbackMetrics {
    pub total_codepoints: u32,
    pub tofu_count: u32,
    /// `tofu_count / total` (0 when empty).
    pub tofu_rate: f64,
    pub zero_tofu: bool,
    pub hits_by_face: std::collections::BTreeMap<String, u32>,
}

/// Default multi-script policy ranges (hosts replace with real faces).
///
/// Expanded for exit #6 honesty: Latin, Greek/Cyrillic, Hebrew, Arabic, Hangul,
/// Thai, CJK, emoji. Host still must supply faces per OS for zero-tofu *render*.
#[must_use]
pub fn default_policy_faces() -> Vec<FontFaceInfo> {
    vec![
        FontFaceInfo {
            id: "latin".into(),
            family: "sans-serif".into(),
            ranges: vec![
                (0x0000, 0x024F), // Basic Latin + Latin Extended
                (0x1E00, 0x1EFF), // Latin Extended Additional
                (0x2000, 0x206F), // General Punctuation
            ],
        },
        FontFaceInfo {
            id: "cyrillic".into(),
            family: "sans-cyrillic".into(),
            ranges: vec![(0x0400, 0x04FF), (0x0500, 0x052F)],
        },
        FontFaceInfo {
            id: "greek".into(),
            family: "sans-greek".into(),
            ranges: vec![(0x0370, 0x03FF)],
        },
        FontFaceInfo {
            id: "hebrew".into(),
            family: "sans-hebrew".into(),
            ranges: vec![(0x0590, 0x05FF)],
        },
        FontFaceInfo {
            id: "arabic".into(),
            family: "sans-arabic".into(),
            ranges: vec![(0x0600, 0x06FF), (0x0750, 0x077F), (0x08A0, 0x08FF)],
        },
        FontFaceInfo {
            id: "hangul".into(),
            family: "sans-hangul".into(),
            ranges: vec![(0xAC00, 0xD7AF), (0x1100, 0x11FF), (0x3130, 0x318F)],
        },
        FontFaceInfo {
            id: "thai".into(),
            family: "sans-thai".into(),
            ranges: vec![(0x0E00, 0x0E7F)],
        },
        FontFaceInfo {
            id: "emoji".into(),
            family: "emoji".into(),
            ranges: vec![
                (0x1F300, 0x1FAFF),
                (0x2600, 0x27BF),
                (0xFE00, 0xFE0F), // variation selectors
            ],
        },
        FontFaceInfo {
            id: "cjk".into(),
            family: "sans-cjk".into(),
            ranges: vec![
                (0x4E00, 0x9FFF),
                (0x3400, 0x4DBF),
                (0x3000, 0x303F),
                (0x3040, 0x30FF), // Hiragana + Katakana
                (0xFF00, 0xFFEF), // Halfwidth/Fullwidth
            ],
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

    #[test]
    fn exit6_emoji_cjk_latin_zero_tofu_under_default_policy() {
        // Policy ranges claim coverage; host still must supply real faces on each OS.
        let chain = FallbackChain::new(default_policy_faces());
        let samples = [
            "Hello",
            "中文测试",
            "日本語かな",
            "emoji 😀🎉",
            "mix A中😀",
            "RTL עברית",
            "Привет",
            "한국어",
            "العربية",
            "ภาษาไทย",
        ];
        let m0 = chain.metrics(samples[0]);
        assert!(m0.zero_tofu);
        let m1 = chain.metrics(samples[1]);
        assert!(m1.zero_tofu, "CJK should hit cjk face");
        let m3 = chain.metrics(samples[3]);
        assert!(m3.zero_tofu, "emoji plane in default policy");
        let m4 = chain.metrics(samples[4]);
        assert!(m4.zero_tofu);
        assert!(m4.hits_by_face.contains_key("latin"));
        assert!(m4.hits_by_face.contains_key("cjk"));
        assert!(m4.hits_by_face.contains_key("emoji"));
        // Expanded policy covers Hebrew/Cyrillic/Hangul/Arabic/Thai at the *policy* layer.
        assert!(chain.metrics(samples[5]).zero_tofu, "hebrew policy");
        assert!(chain.metrics(samples[6]).zero_tofu, "cyrillic policy");
        assert!(chain.metrics(samples[7]).zero_tofu, "hangul policy");
        assert!(chain.metrics(samples[8]).zero_tofu, "arabic policy");
        assert!(chain.metrics(samples[9]).zero_tofu, "thai policy");
        // Still may tofu: rare scripts (e.g. Cherokee) remain outside policy.
        let m_cherokee = chain.metrics("ᏣᎳᎩ");
        assert!(m_cherokee.tofu_count > 0, "Cherokee remains out of policy");
    }

    #[test]
    fn metrics_rate_is_adversarial() {
        let chain = FallbackChain::new(vec![FontFaceInfo {
            id: "ascii".into(),
            family: "mono".into(),
            ranges: vec![(0x20, 0x7E)],
        }]);
        let m = chain.metrics("ab中");
        assert_eq!(m.total_codepoints, 3);
        assert_eq!(m.tofu_count, 1);
        assert!((m.tofu_rate - 1.0 / 3.0).abs() < 1e-9);
        assert!(!m.zero_tofu);
    }
}