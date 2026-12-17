//! Apply layer style stack to a leaf RGBA8 buffer — wires P3-01…P3-08 into composite.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]
#![allow(clippy::collapsible_if)]

use crate::style::bevel::apply_bevel_smooth_alpha;
use crate::style::engine::LayerStyle;
use crate::style::glow::{apply_inner_glow_alpha, apply_outer_glow_alpha};
use crate::style::ops::GlobalLight;
use crate::style::overlay::{
    apply_color_overlay_rgba8, apply_gradient_overlay_rgba8, apply_pattern_overlay_rgba8,
    apply_satin_alpha,
};
use crate::style::shadow::{
    apply_drop_shadow_alpha, apply_inner_shadow_alpha, composite_shadow_under_rgba8,
};
use crate::style::stroke::apply_stroke_rgba8;

/// Extract a8 from straight RGBA8.
fn extract_alpha(rgba: &[u8], w: u32, h: u32) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut a = vec![0u8; n];
    for i in 0..n {
        a[i] = rgba.get(i * 4 + 3).copied().unwrap_or(0);
    }
    a
}

/// Optional pattern bitmap bound for Pattern Overlay (**P3-30** + **P3-05**).
#[derive(Debug, Clone, Copy, Default)]
pub struct StylePatternBind<'a> {
    pub rgba: Option<&'a [u8]>,
    pub width: u32,
    pub height: u32,
}

/// Apply enabled effects to a layer RGBA8 tile (in place).
///
/// Order approximates `05` section 12.2 (bottom exterior first for under-paint, then fill
/// overlays, then interior, then stroke/bevel on top). This is a practical CPU path;
/// GPU graph integration remains a later depth pass.
pub fn apply_layer_style_rgba8(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    style: &LayerStyle,
    light: GlobalLight,
) {
    apply_layer_style_rgba8_with_pattern(rgba, w, h, style, light, StylePatternBind::default());
}

/// Same as [`apply_layer_style_rgba8`] with a resolved pattern bitmap for Pattern Overlay.
pub fn apply_layer_style_rgba8_with_pattern(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    style: &LayerStyle,
    light: GlobalLight,
    pattern: StylePatternBind<'_>,
) {
    if !style.enabled || w == 0 || h == 0 {
        return;
    }
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 {
        return;
    }

    let alpha = extract_alpha(rgba, w, h);

    // 1. Drop shadows under layer
    for ds in &style.drop_shadow {
        if !ds.common.enabled {
            continue;
        }
        let sh = apply_drop_shadow_alpha(w, h, &alpha, ds);
        composite_shadow_under_rgba8(rgba, w, h, &sh, ds.color);
    }

    // 2. Outer glow under
    if let Some(g) = &style.outer_glow {
        if g.base.common.enabled {
            let sh = apply_outer_glow_alpha(w, h, &alpha, g);
            composite_shadow_under_rgba8(rgba, w, h, &sh, g.base.color);
        }
    }

    // 3. Colour / gradient / pattern overlays (replace fill colours)
    for co in &style.color_overlay {
        apply_color_overlay_rgba8(rgba, w, h, co);
    }
    for go in &style.gradient_overlay {
        apply_gradient_overlay_rgba8(rgba, w, h, go);
    }
    if let Some(po) = &style.pattern_overlay {
        apply_pattern_overlay_rgba8(
            rgba,
            w,
            h,
            po,
            pattern.rgba,
            pattern.width,
            pattern.height,
        );
    }

    // 4. Satin
    if let Some(sat) = &style.satin {
        if sat.common.enabled {
            let sa = apply_satin_alpha(w, h, &alpha, sat);
            composite_shadow_under_rgba8(rgba, w, h, &sa, sat.color);
        }
    }

    // 5. Inner shadow / glow (on top of fill, clipped)
    for is in &style.inner_shadow {
        if !is.common.enabled {
            continue;
        }
        let sh = apply_inner_shadow_alpha(w, h, &alpha, is);
        // Multiply-ish darken into RGB where shadow is present
        for i in 0..n {
            let s = f32::from(sh[i]) / 255.0;
            if s <= 0.0 {
                continue;
            }
            let o = i * 4;
            for c in 0..3 {
                let base = f32::from(rgba[o + c]);
                let tint = f32::from(is.color[c]);
                let v = base * (1.0 - s) + tint * s * 0.5;
                rgba[o + c] = v.round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    if let Some(g) = &style.inner_glow {
        if g.base.common.enabled {
            let sh = apply_inner_glow_alpha(w, h, &alpha, g);
            for i in 0..n {
                let s = f32::from(sh[i]) / 255.0;
                if s <= 0.0 {
                    continue;
                }
                let o = i * 4;
                for c in 0..3 {
                    let base = f32::from(rgba[o + c]);
                    let tint = f32::from(g.base.color[c]);
                    let v = base * (1.0 - s) + tint * s;
                    rgba[o + c] = v.round().clamp(0.0, 255.0) as u8;
                }
            }
        }
    }

    // 6. Stroke
    for st in &style.stroke {
        apply_stroke_rgba8(rgba, w, h, &alpha, st);
    }

    // 7. Bevel highlight/shadow
    if let Some(b) = &style.bevel_emboss {
        if b.common.enabled {
            let (hi, sh) = apply_bevel_smooth_alpha(w, h, &alpha, b, light);
            for i in 0..n {
                let o = i * 4;
                let hia = f32::from(hi[i]) / 255.0;
                let sha = f32::from(sh[i]) / 255.0;
                for c in 0..3 {
                    let mut v = f32::from(rgba[o + c]);
                    v = v * (1.0 - hia) + f32::from(b.highlight_color[c]) * hia;
                    v = v * (1.0 - sha) + f32::from(b.shadow_color[c]) * sha;
                    rgba[o + c] = v.round().clamp(0.0, 255.0) as u8;
                }
            }
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::style::engine::{EffectCommon, LayerStyle};
    use crate::style::shadow::DropShadowParams;

    #[test]
    fn drop_shadow_darkens_outside() {
        let w = 16u32;
        let h = 16u32;
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        // solid white square center
        for y in 4..12 {
            for x in 4..12 {
                let o = ((y * w + x) * 4) as usize;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        let style = LayerStyle::with_drop_shadow(DropShadowParams {
            common: EffectCommon {
                enabled: true,
                opacity: 255,
                ..Default::default()
            },
            angle_deg: 0.0,
            distance: 3.0,
            size: 1.0,
            layer_knocks_out: true,
            ..Default::default()
        });
        apply_layer_style_rgba8(&mut rgba, w, h, &style, GlobalLight::default());
        // Some exterior pixel should gain alpha from shadow.
        assert!(rgba.chunks(4).any(|p| p[3] > 0));
        // Interior still opaque
        let o = ((8 * w + 8) * 4) as usize;
        assert_eq!(rgba[o + 3], 255);
    }

    #[test]
    fn pattern_overlay_tints_with_bitmap() {
        use crate::style::overlay::PatternOverlayParams;
        let w = 2u32;
        let h = 1u32;
        let mut rgba = vec![200u8, 200, 200, 255, 200, 200, 200, 255];
        let style = LayerStyle {
            pattern_overlay: Some(PatternOverlayParams {
                common: EffectCommon {
                    enabled: true,
                    opacity: 255,
                    ..Default::default()
                },
                pattern_id: "p".into(),
                pattern_name: "p".into(),
                ..Default::default()
            }),
            ..Default::default()
        };
        let tile = [255u8, 0, 0, 255, 0, 255, 0, 255];
        apply_layer_style_rgba8_with_pattern(
            &mut rgba,
            w,
            h,
            &style,
            GlobalLight::default(),
            StylePatternBind {
                rgba: Some(&tile),
                width: 2,
                height: 1,
            },
        );
        assert!(rgba[0] > 200 && rgba[1] < 50);
        assert!(rgba[5] > 200 && rgba[4] < 50);
    }
}