//! Font fallback chain — **P3-16** (ours; no fontdb/cosmic-text).
//!
//! Spec (`06` §4.12): itemize by script → shape → for each cluster that yields
//! `.notdef`, walk user → policy → last-resort faces, re-shape, record
//! substitution. **Originally requested family is preserved** for PSD export.
//!
//! OS enumeration is host-side (`packages/platform`); this module is pure policy
//! plus cluster resolution. Real OpenType faces are supplied by the host when shaping.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Unicode script role for fallback routing (coarse, Phase-3-sized).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Script {
    Latin,
    Greek,
    Cyrillic,
    Hebrew,
    Arabic,
    Hangul,
    Thai,
    Cjk,
    Emoji,
    /// Common / Inherited / unknown — prefer primary Latin face.
    Common,
    /// Explicitly uncovered by default policy (may tofu).
    Other,
}

/// Map a codepoint to a coarse script role.
#[must_use]
pub fn script_of(cp: u32) -> Script {
    match cp {
        // Combining marks / ZWJ → Common (inherit previous run in itemize).
        0x0300..=0x036F | 0x200B..=0x200D => Script::Common,
        0x0000..=0x024F | 0x1E00..=0x1EFF => Script::Latin,
        0x0370..=0x03FF => Script::Greek,
        0x0400..=0x052F => Script::Cyrillic,
        0x0590..=0x05FF => Script::Hebrew,
        0x0600..=0x06FF | 0x0750..=0x077F | 0x08A0..=0x08FF => Script::Arabic,
        0x0E00..=0x0E7F => Script::Thai,
        0x1100..=0x11FF | 0x3130..=0x318F | 0xAC00..=0xD7AF => Script::Hangul,
        0x3000..=0x30FF | 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xFF00..=0xFFEF => Script::Cjk,
        0x1F300..=0x1FAFF | 0x2600..=0x27BF | 0xFE00..=0xFE0F => Script::Emoji,
        _ => Script::Other,
    }
}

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

    /// Resolve preferring a user-requested family name when that face covers `cp`.
    #[must_use]
    pub fn resolve_preferring(&self, cp: u32, requested_family: &str) -> Option<&FontFaceInfo> {
        let req = requested_family.trim();
        if !req.is_empty() {
            if let Some(f) = self
                .faces
                .iter()
                .find(|f| f.family.eq_ignore_ascii_case(req) && f.covers(cp))
            {
                return Some(f);
            }
            // Also match by id (host may use family as id).
            if let Some(f) = self
                .faces
                .iter()
                .find(|f| f.id.eq_ignore_ascii_case(req) && f.covers(cp))
            {
                return Some(f);
            }
        }
        self.resolve(cp)
    }

    /// True when every codepoint in `text` resolves (zero tofu).
    #[must_use]
    pub fn covers_text(&self, text: &str) -> bool {
        text.chars().all(|c| self.resolve(c as u32).is_some())
    }

    /// Per-codepoint face assignment for a string.
    #[must_use]
    pub fn assign(&self, text: &str) -> Vec<(char, Option<String>)> {
        text.chars()
            .map(|c| (c, self.resolve(c as u32).map(|f| f.id.clone())))
            .collect()
    }

    /// Contiguous runs of (script, face_id) for layout/shaping (**06** §4.12 itemize).
    #[must_use]
    pub fn itemize(&self, text: &str, requested_family: &str) -> Vec<FallbackRun> {
        itemize_with_chain(text, requested_family, self)
    }

    /// LFA metrics for exit #6 (tofu rate over a string).
    #[must_use]
    pub fn metrics(&self, text: &str) -> FallbackMetrics {
        let mut total = 0u32;
        let mut tofu = 0u32;
        let mut by_face: std::collections::BTreeMap<String, u32> =
            std::collections::BTreeMap::new();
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

/// One contiguous itemized run (script + resolved face).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FallbackRun {
    /// UTF-8 byte start in source text.
    pub byte_start: usize,
    /// UTF-8 byte end (exclusive).
    pub byte_end: usize,
    /// Char index start (scalar values).
    pub char_start: usize,
    /// Number of scalar values in this run.
    pub char_len: usize,
    pub script: Script,
    /// Policy/host face id when resolved.
    pub face_id: Option<String>,
    /// Family name actually used for shaping (may differ from requested).
    pub family_used: Option<String>,
    /// True when `family_used` is not the user-requested family (substitution).
    pub substituted: bool,
    /// Slice text for this run.
    pub text: String,
}

/// Full fallback resolve result — original family preserved for PSD.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FallbackResolve {
    /// User-requested family name — **never silently replaced for export**.
    pub original_family: String,
    pub runs: Vec<FallbackRun>,
    pub tofu_clusters: u32,
    pub substitution_count: u32,
}

/// Itemize `text` into script/face runs, preferring `requested_family` when it covers.
#[must_use]
pub fn itemize_with_chain(
    text: &str,
    requested_family: &str,
    chain: &FallbackChain,
) -> Vec<FallbackRun> {
    let mut runs: Vec<FallbackRun> = Vec::new();
    let mut byte_i = 0usize;
    let mut char_i = 0usize;
    let mut prev_script: Option<Script> = None;
    let mut prev_face: Option<String> = None;
    let mut run_byte_start = 0usize;
    let mut run_char_start = 0usize;
    let mut run_text = String::new();
    let mut run_script = Script::Common;
    let mut run_face: Option<String> = None;
    let mut run_family: Option<String> = None;

    let flush = |runs: &mut Vec<FallbackRun>,
                 run_text: &mut String,
                 run_byte_start: usize,
                 byte_end: usize,
                 run_char_start: usize,
                 char_end: usize,
                 run_script: Script,
                 run_face: &Option<String>,
                 run_family: &Option<String>,
                 requested: &str| {
        if run_text.is_empty() {
            return;
        }
        let substituted = match (run_family.as_deref(), requested.trim()) {
            (Some(used), req) if !req.is_empty() => !used.eq_ignore_ascii_case(req),
            (None, req) if !req.is_empty() => true,
            _ => false,
        };
        runs.push(FallbackRun {
            byte_start: run_byte_start,
            byte_end,
            char_start: run_char_start,
            char_len: char_end - run_char_start,
            script: run_script,
            face_id: run_face.clone(),
            family_used: run_family.clone(),
            substituted,
            text: std::mem::take(run_text),
        });
    };

    for ch in text.chars() {
        let cp = ch as u32;
        let ch_len = ch.len_utf8();
        let mut scr = script_of(cp);
        // Common inherits previous script so combining marks stay on the same run.
        if scr == Script::Common {
            scr = prev_script.unwrap_or(Script::Latin);
        }
        let face = chain.resolve_preferring(cp, requested_family);
        let face_id = face.map(|f| f.id.clone());
        let family = face.map(|f| f.family.clone());

        let break_run = if run_text.is_empty() {
            false
        } else {
            // Break on script change or face change (except Common already inherited).
            Some(scr) != prev_script || face_id != prev_face
        };

        if break_run {
            flush(
                &mut runs,
                &mut run_text,
                run_byte_start,
                byte_i,
                run_char_start,
                char_i,
                run_script,
                &run_face,
                &run_family,
                requested_family,
            );
            run_byte_start = byte_i;
            run_char_start = char_i;
        }

        if run_text.is_empty() {
            run_script = scr;
            run_face = face_id.clone();
            run_family = family.clone();
        }
        run_text.push(ch);
        prev_script = Some(scr);
        prev_face = face_id;
        byte_i += ch_len;
        char_i += 1;
    }
    flush(
        &mut runs,
        &mut run_text,
        run_byte_start,
        byte_i,
        run_char_start,
        char_i,
        run_script,
        &run_face,
        &run_family,
        requested_family,
    );
    runs
}

/// Full resolve: itemize + tofu/substitution counts. Original family never mutated.
#[must_use]
pub fn resolve_fallback(
    text: &str,
    requested_family: &str,
    chain: &FallbackChain,
) -> FallbackResolve {
    let runs = itemize_with_chain(text, requested_family, chain);
    let tofu_clusters = runs.iter().filter(|r| r.face_id.is_none()).count() as u32;
    let substitution_count = runs.iter().filter(|r| r.substituted).count() as u32;
    FallbackResolve {
        original_family: requested_family.to_string(),
        runs,
        tofu_clusters,
        substitution_count,
    }
}

/// Walk an ordered face list for a cluster after a `.notdef` (glyph id 0).
///
/// Returns the index of the first face that claims coverage for every codepoint
/// in `cluster` and is after `start_index`. Used by shaping to re-try.
#[must_use]
pub fn next_covering_face(
    chain: &FallbackChain,
    cluster: &str,
    start_index: usize,
) -> Option<usize> {
    for (i, face) in chain.faces.iter().enumerate().skip(start_index) {
        if cluster.chars().all(|c| face.covers(c as u32)) {
            return Some(i);
        }
    }
    None
}

/// True when a shaped glyph id list is all `.notdef` (glyph 0) — tofu signal.
#[must_use]
pub fn is_all_notdef(glyph_ids: &[u16]) -> bool {
    !glyph_ids.is_empty() && glyph_ids.iter().all(|&g| g == 0)
}

/// True when any glyph is `.notdef`.
#[must_use]
pub fn has_notdef(glyph_ids: &[u16]) -> bool {
    glyph_ids.contains(&0)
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
        // Last-resort: claims BMP Basic Multilingual Plane for residual (still may
        // not render without a host face — policy honesty for chain walk).
        FontFaceInfo {
            id: "lastResort".into(),
            family: "last-resort".into(),
            ranges: vec![(0x0000, 0xFFFF)],
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn latin_and_cjk_resolve() {
        let chain = FallbackChain::new(default_policy_faces());
        assert_eq!(
            chain.resolve('A' as u32).map(|f| f.id.as_str()),
            Some("latin")
        );
        assert_eq!(
            chain.resolve('中' as u32).map(|f| f.id.as_str()),
            Some("cjk")
        );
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
        // Cherokee is covered by last-resort BMP range — not tofu under full policy.
        // Without lastResort it would tofu; verify Other script classification.
        assert_eq!(script_of('Ꮳ' as u32), Script::Other);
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

    #[test]
    fn itemize_splits_latin_cjk_emoji() {
        let chain = FallbackChain::new(default_policy_faces());
        let runs = chain.itemize("A中😀", "MyFont");
        assert!(runs.len() >= 3, "expected ≥3 runs, got {:?}", runs);
        assert_eq!(runs[0].script, Script::Latin);
        assert_eq!(runs[0].face_id.as_deref(), Some("latin"));
        assert!(runs.iter().any(|r| r.script == Script::Cjk));
        assert!(runs.iter().any(|r| r.script == Script::Emoji));
        // Original family preserved at resolve level even when substituted.
        let res = resolve_fallback("A中", "MyFont", &chain);
        assert_eq!(res.original_family, "MyFont");
        assert!(
            res.substitution_count >= 1,
            "MyFont not in chain → substituted"
        );
    }

    #[test]
    fn prefer_requested_family_when_it_covers() {
        let mut faces = default_policy_faces();
        faces.insert(
            0,
            FontFaceInfo {
                id: "user".into(),
                family: "MyFont".into(),
                ranges: vec![(0x0000, 0x007F)],
            },
        );
        let chain = FallbackChain::new(faces);
        let f = chain.resolve_preferring('A' as u32, "MyFont").unwrap();
        assert_eq!(f.id, "user");
        let f2 = chain.resolve_preferring('中' as u32, "MyFont").unwrap();
        assert_eq!(f2.id, "cjk"); // MyFont doesn't cover CJK
    }

    #[test]
    fn next_covering_face_skips_to_cjk() {
        let chain = FallbackChain::new(default_policy_faces());
        // Start after latin (index 0) — CJK is later.
        let i = next_covering_face(&chain, "中", 1).expect("cjk face");
        assert_eq!(chain.faces[i].id, "cjk");
    }

    #[test]
    fn notdef_helpers() {
        assert!(is_all_notdef(&[0, 0]));
        assert!(!is_all_notdef(&[0, 1]));
        assert!(has_notdef(&[1, 0, 2]));
        assert!(!has_notdef(&[1, 2]));
    }

    #[test]
    fn original_family_never_mutated() {
        let chain = FallbackChain::new(default_policy_faces());
        let r = resolve_fallback("Hello中", "RequestedFamily", &chain);
        assert_eq!(r.original_family, "RequestedFamily");
        // Every substituted run still carries original at resolve root.
        assert!(r.runs.iter().any(|run| run.substituted));
    }
}
