//! Style fidelity harness — **P3 exit #1** structural + determinism.
//!
//! Full ±2/255 vs Photoshop is a measurement gate requiring PS goldens.
//! This module ships a **40-case** parameter sweep that asserts:
//! - determinism (same input → identical RGBA)
//! - expand radius non-negative
//! - no out-of-bounds writes / panics
//!
//! Self-reference regression net (not PS goldens — those must not be blessed from self).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use crate::document::BlendMode;
use crate::style::apply::apply_layer_style_rgba8;
use crate::style::bevel::{BevelDirection, BevelEmbossParams, BevelStyle, BevelTechnique};
use crate::style::engine::{effect_expand_px, EffectCommon, LayerStyle};
use crate::style::glow::{
    GlowParams, GlowSource, GlowTechnique, InnerGlowParams, OuterGlowParams,
};
use crate::style::ops::GlobalLight;
use crate::style::overlay::{
    ColorOverlayParams, GradientOverlayParams, PatternOverlayParams, SatinParams,
};
use crate::style::shadow::{DropShadowParams, InnerShadowParams};
use crate::style::stroke::{StrokeFill, StrokeParams, StrokePosition};

/// One sweep case.
#[derive(Debug, Clone)]
pub struct StyleFidelityCase {
    pub id: u32,
    pub label: &'static str,
    pub style: LayerStyle,
}

fn common(opacity: u8) -> EffectCommon {
    EffectCommon {
        enabled: true,
        blend_mode: BlendMode::NORMAL,
        opacity,
    }
}

/// 40-case parameter sweep covering the ten effect kinds (4 params × 10).
#[must_use]
pub fn style_fidelity_cases() -> Vec<StyleFidelityCase> {
    let mut cases = Vec::with_capacity(40);
    let mut id = 0u32;
    // Drop shadow
    for &(dist, size, op) in &[
        (0.0_f32, 0.0, 255u8),
        (4.0, 2.0, 200),
        (12.0, 8.0, 128),
        (24.0, 16.0, 64),
    ] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "dropShadow",
            style: LayerStyle {
                drop_shadow: vec![DropShadowParams {
                    common: common(op),
                    distance: dist,
                    size,
                    ..Default::default()
                }],
                ..Default::default()
            },
        });
    }
    // Inner shadow
    for &(dist, size, op) in &[
        (2.0_f32, 1.0, 255u8),
        (6.0, 3.0, 180),
        (10.0, 5.0, 100),
        (16.0, 8.0, 50),
    ] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "innerShadow",
            style: LayerStyle {
                inner_shadow: vec![InnerShadowParams {
                    common: common(op),
                    distance: dist,
                    size,
                    ..Default::default()
                }],
                ..Default::default()
            },
        });
    }
    // Outer glow
    for &(size, op) in &[(2.0_f32, 255u8), (6.0, 200), (12.0, 128), (20.0, 64)] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "outerGlow",
            style: LayerStyle {
                outer_glow: Some(OuterGlowParams {
                    base: GlowParams {
                        common: common(op),
                        size,
                        technique: GlowTechnique::Softer,
                        ..Default::default()
                    },
                    spread: 0.0,
                }),
                ..Default::default()
            },
        });
    }
    // Inner glow
    for &(size, op) in &[(2.0_f32, 255u8), (6.0, 200), (12.0, 128), (20.0, 64)] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "innerGlow",
            style: LayerStyle {
                inner_glow: Some(InnerGlowParams {
                    base: GlowParams {
                        common: common(op),
                        size,
                        technique: GlowTechnique::Softer,
                        ..Default::default()
                    },
                    glow_source: GlowSource::Edge,
                    choke: 0.0,
                }),
                ..Default::default()
            },
        });
    }
    // Color overlay
    for &(r, g, b, op) in &[
        (255u8, 0u8, 0u8, 255u8),
        (0, 255, 0, 200),
        (0, 0, 255, 128),
        (255, 255, 0, 64),
    ] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "colorOverlay",
            style: LayerStyle {
                color_overlay: vec![ColorOverlayParams {
                    common: common(op),
                    color: [r, g, b],
                }],
                ..Default::default()
            },
        });
    }
    // Stroke
    for &(size, op) in &[(1.0_f32, 255u8), (2.0, 200), (4.0, 128), (8.0, 64)] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "stroke",
            style: LayerStyle {
                stroke: vec![StrokeParams {
                    common: common(op),
                    size,
                    position: StrokePosition::Outside,
                    overprint: false,
                    fill: StrokeFill::Color { color: [0, 0, 0] },
                }],
                ..Default::default()
            },
        });
    }
    // Gradient overlay
    for &op in &[255u8, 200, 128, 64] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "gradientOverlay",
            style: LayerStyle {
                gradient_overlay: vec![GradientOverlayParams {
                    common: common(op),
                    ..Default::default()
                }],
                ..Default::default()
            },
        });
    }
    // Satin
    for &(size, op) in &[(2.0_f32, 255u8), (6.0, 180), (10.0, 100), (14.0, 50)] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "satin",
            style: LayerStyle {
                satin: Some(SatinParams {
                    common: common(op),
                    color: [0, 0, 0],
                    angle_deg: 19.0,
                    distance: 11.0,
                    size,
                    invert: false,
                }),
                ..Default::default()
            },
        });
    }
    // Pattern overlay
    for &op in &[255u8, 200, 128, 64] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "patternOverlay",
            style: LayerStyle {
                pattern_overlay: Some(PatternOverlayParams {
                    common: common(op),
                    ..Default::default()
                }),
                ..Default::default()
            },
        });
    }
    // Bevel
    for &(depth, size) in &[(50.0_f32, 2.0), (100.0, 5.0), (150.0, 10.0), (200.0, 15.0)] {
        id += 1;
        cases.push(StyleFidelityCase {
            id,
            label: "bevelEmboss",
            style: LayerStyle {
                bevel_emboss: Some(BevelEmbossParams {
                    common: common(255),
                    style: BevelStyle::InnerBevel,
                    technique: BevelTechnique::Smooth,
                    depth,
                    direction: BevelDirection::Up,
                    size,
                    soften: 0.0,
                    angle_deg: 120.0,
                    use_global_light: true,
                    altitude_deg: 30.0,
                    highlight_color: [255, 255, 255],
                    highlight_opacity: 191,
                    shadow_color: [0, 0, 0],
                    shadow_opacity: 191,
                }),
                ..Default::default()
            },
        });
    }
    debug_assert_eq!(cases.len(), 40);
    cases
}

/// Filled circle alpha disc in straight RGBA (white).
pub fn disc_rgba(w: u32, h: u32) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut rgba = vec![0u8; n * 4];
    let cx = w as f32 / 2.0;
    let cy = h as f32 / 2.0;
    let r = (w.min(h) as f32) * 0.3;
    for y in 0..h as i32 {
        for x in 0..w as i32 {
            let dx = x as f32 + 0.5 - cx;
            let dy = y as f32 + 0.5 - cy;
            if dx * dx + dy * dy <= r * r {
                let o = ((y as u32 * w + x as u32) * 4) as usize;
                rgba[o] = 240;
                rgba[o + 1] = 240;
                rgba[o + 2] = 240;
                rgba[o + 3] = 255;
            }
        }
    }
    rgba
}

/// Max abs channel delta between two equal-length buffers.
#[must_use]
pub fn max_abs_delta(a: &[u8], b: &[u8]) -> u8 {
    let n = a.len().min(b.len());
    let mut m = 0u8;
    for i in 0..n {
        let d = a[i].abs_diff(b[i]);
        if d > m {
            m = d;
        }
    }
    m
}

/// Run one case: apply style twice, require bit-identical + non-negative expand.
pub fn run_style_case(case: &StyleFidelityCase, w: u32, h: u32) -> Result<(), String> {
    let light = GlobalLight::default();
    let mut a = disc_rgba(w, h);
    let mut b = a.clone();
    apply_layer_style_rgba8(&mut a, w, h, &case.style, light);
    apply_layer_style_rgba8(&mut b, w, h, &case.style, light);
    let d = max_abs_delta(&a, &b);
    if d != 0 {
        return Err(format!(
            "case {} ({}) not deterministic: max delta {d}",
            case.id, case.label
        ));
    }
    let exp = effect_expand_px(&case.style);
    if exp < 0 {
        return Err(format!("case {} expand negative: {exp}", case.id));
    }
    Ok(())
}

/// Run all 40 cases; returns (fail count, messages).
pub fn run_style_fidelity_suite(w: u32, h: u32) -> (usize, Vec<String>) {
    let cases = style_fidelity_cases();
    let mut fails = Vec::new();
    for c in &cases {
        if let Err(e) = run_style_case(c, w, h) {
            fails.push(e);
        }
    }
    (fails.len(), fails)
}

/// Render one case to straight RGBA8 (candidate for golden comparison — not a golden).
#[must_use]
pub fn render_style_case_rgba(case: &StyleFidelityCase, w: u32, h: u32) -> Vec<u8> {
    let light = GlobalLight::default();
    let mut rgba = disc_rgba(w, h);
    apply_layer_style_rgba8(&mut rgba, w, h, &case.style, light);
    rgba
}

/// Write `case-NN.out.rgba` candidates into `dir`. Never writes `case-NN.rgba` goldens.
///
/// Returns number of files written. Callers must not rename outputs to goldens.
pub fn write_style_candidates(dir: &std::path::Path, w: u32, h: u32) -> Result<usize, String> {
    std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let cases = style_fidelity_cases();
    let mut n = 0usize;
    for case in &cases {
        let rgba = render_style_case_rgba(case, w, h);
        // Zero-pad case id to match tools/style-fidelity inventory (case-00 … case-39).
        let name = format!("case-{:02}.out.rgba", case.id.saturating_sub(1));
        let path = dir.join(&name);
        std::fs::write(&path, &rgba).map_err(|e| format!("{}: {e}", path.display()))?;
        n += 1;
    }
    // Marker: this directory holds candidates only.
    let marker = dir.join("CANDIDATES_ONLY.txt");
    let _ = std::fs::write(
        marker,
        "These are Psyclone render candidates (*.out.rgba).\n\
         Do NOT rename to case-NN.rgba — those goldens must come from Photoshop.\n",
    );
    Ok(n)
}

/// Deterministic FNV-1a style fingerprint of all 40 cases at given size.
/// **Not** a Photoshop golden — self-regression only (Spine: do not bless as PS).
#[must_use]
pub fn style_suite_fingerprint(w: u32, h: u32) -> u64 {
    let light = GlobalLight::default();
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    const PRIME: u64 = 0x100_0000_01b3;
    for case in style_fidelity_cases() {
        let mut rgba = disc_rgba(w, h);
        apply_layer_style_rgba8(&mut rgba, w, h, &case.style, light);
        for &b in &rgba {
            hash ^= u64::from(b);
            hash = hash.wrapping_mul(PRIME);
        }
        hash ^= u64::from(case.id);
        hash = hash.wrapping_mul(PRIME);
    }
    hash
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn forty_cases_defined() {
        assert_eq!(style_fidelity_cases().len(), 40);
    }

    #[test]
    fn forty_cases_deterministic_on_disc() {
        let (nfail, fails) = run_style_fidelity_suite(64, 64);
        assert_eq!(nfail, 0, "failures: {fails:?}");
    }

    #[test]
    fn suite_fingerprint_is_stable_self_regression() {
        // Self-oracle only — never promote this hash to a PS golden (Spine trap).
        let a = style_suite_fingerprint(32, 32);
        let b = style_suite_fingerprint(32, 32);
        assert_eq!(a, b);
        assert_ne!(a, 0);
        // Different size must differ (adversarial: hash covers pixels).
        let c = style_suite_fingerprint(48, 48);
        assert_ne!(a, c);
    }

    #[test]
    fn write_style_candidates_emits_out_not_goldens() {
        let dir = std::env::temp_dir().join(format!(
            "psy-style-cand-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let n = write_style_candidates(&dir, 16, 16).expect("write");
        assert_eq!(n, 40);
        assert!(dir.join("case-00.out.rgba").exists());
        assert!(dir.join("case-39.out.rgba").exists());
        // Adversarial: never write goldens named case-NN.rgba
        assert!(!dir.join("case-00.rgba").exists());
        assert!(dir.join("CANDIDATES_ONLY.txt").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn drop_shadow_expand_grows_with_size() {
        let small = LayerStyle {
            drop_shadow: vec![DropShadowParams {
                common: common(255),
                distance: 0.0,
                size: 2.0,
                ..Default::default()
            }],
            ..Default::default()
        };
        let large = LayerStyle {
            drop_shadow: vec![DropShadowParams {
                common: common(255),
                distance: 0.0,
                size: 20.0,
                ..Default::default()
            }],
            ..Default::default()
        };
        assert!(effect_expand_px(&large) >= effect_expand_px(&small));
    }
}
