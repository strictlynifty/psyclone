//! Colour / Gradient / Pattern Overlay + Satin — **P3-05**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use serde::{Deserialize, Serialize};

use super::engine::EffectCommon;
use crate::document::{FillContent, GradientFill, sample_fill};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ColorOverlayParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub color: [u8; 3],
}

impl Default for ColorOverlayParams {
    fn default() -> Self {
        Self {
            common: EffectCommon::default(),
            color: [255, 0, 0],
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GradientOverlayParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub gradient: GradientFill,
    pub reverse: bool,
    pub align_with_layer: bool,
    pub angle_deg: f32,
    /// Percent 10..150.
    pub scale: f32,
    pub dither: bool,
    /// Percent -100..100.
    pub offset: [f32; 2],
}

impl Default for GradientOverlayParams {
    fn default() -> Self {
        Self {
            common: EffectCommon::default(),
            gradient: GradientFill::default(),
            reverse: false,
            align_with_layer: true,
            angle_deg: 90.0,
            scale: 100.0,
            dither: false,
            offset: [0.0, 0.0],
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PatternOverlayParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub pattern_id: String,
    pub pattern_name: String,
    pub angle_deg: f32,
    /// Percent 1..1000.
    pub scale: f32,
    pub link_with_layer: bool,
    pub offset: [f32; 2],
}

impl Default for PatternOverlayParams {
    fn default() -> Self {
        Self {
            common: EffectCommon::default(),
            pattern_id: String::new(),
            pattern_name: String::new(),
            angle_deg: 0.0,
            scale: 100.0,
            link_with_layer: true,
            offset: [0.0, 0.0],
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SatinParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub color: [u8; 3],
    pub angle_deg: f32,
    pub distance: f32,
    pub size: f32,
    pub invert: bool,
}

impl Default for SatinParams {
    fn default() -> Self {
        Self {
            common: EffectCommon {
                enabled: true,
                blend_mode: crate::document::BlendMode::MULTIPLY,
                opacity: 128,
            },
            color: [0, 0, 0],
            angle_deg: 19.0,
            distance: 11.0,
            size: 14.0,
            invert: true,
        }
    }
}

/// Apply colour overlay: replace RGB under layer alpha, keep alpha, scale by opacity.
pub fn apply_color_overlay_rgba8(rgba: &mut [u8], w: u32, h: u32, params: &ColorOverlayParams) {
    if !params.common.enabled {
        return;
    }
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 {
        return;
    }
    let op = f32::from(params.common.opacity) / 255.0;
    for i in 0..n {
        let o = i * 4;
        let a = f32::from(rgba[o + 3]) / 255.0;
        if a <= 0.0 {
            continue;
        }
        for c in 0..3 {
            let src = f32::from(params.color[c]);
            let dst = f32::from(rgba[o + c]);
            rgba[o + c] = (dst * (1.0 - op) + src * op).round().clamp(0.0, 255.0) as u8;
        }
    }
}

/// Apply gradient overlay sampled across layer bounds (document-local 0..w, 0..h).
pub fn apply_gradient_overlay_rgba8(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    params: &GradientOverlayParams,
) {
    if !params.common.enabled || w == 0 || h == 0 {
        return;
    }
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 {
        return;
    }
    let op = f32::from(params.common.opacity) / 255.0;
    let mut grad = params.gradient.clone();
    // Honour reverse by swapping stop positions.
    if params.reverse {
        for stop in &mut grad.stops {
            stop.t = 1.0 - stop.t;
        }
        grad.stops
            .sort_by(|a, b| a.t.partial_cmp(&b.t).unwrap_or(std::cmp::Ordering::Equal));
    }
    grad.angle_deg = params.angle_deg;
    grad.scale = (params.scale / 100.0).clamp(0.1, 1.5);
    let fill = FillContent::Gradient(grad);
    for y in 0..h {
        for x in 0..w {
            let i = (y * w + x) as usize;
            let o = i * 4;
            if rgba[o + 3] == 0 {
                continue;
            }
            let u = (x as f32 + 0.5) / w as f32;
            let v = (y as f32 + 0.5) / h as f32;
            let px = sample_fill(&fill, u, v);
            let ch = [px.r, px.g, px.b];
            for c in 0..3 {
                let src = f32::from(ch[c]);
                let dst = f32::from(rgba[o + c]);
                rgba[o + c] = (dst * (1.0 - op) + src * op).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
}

/// Satin: dual offset of alpha, difference, blur approximation via offset XOR.
#[must_use]
pub fn apply_satin_alpha(w: u32, h: u32, layer_alpha: &[u8], params: &SatinParams) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut out = vec![0u8; n];
    if !params.common.enabled || layer_alpha.len() < n {
        return out;
    }
    let rad = params.angle_deg.to_radians();
    let dx = params.distance * rad.cos();
    let dy = params.distance * rad.sin();
    let wi = w as i32;
    let hi = h as i32;
    let sample = |src: &[u8], x: f32, y: f32| -> f32 {
        let xi = x.round() as i32;
        let yi = y.round() as i32;
        if xi < 0 || yi < 0 || xi >= wi || yi >= hi {
            0.0
        } else {
            f32::from(src[(yi * wi + xi) as usize]) / 255.0
        }
    };
    for y in 0..hi {
        for x in 0..wi {
            let a0 = sample(layer_alpha, x as f32 + dx, y as f32 + dy);
            let a1 = sample(layer_alpha, x as f32 - dx, y as f32 - dy);
            let mut v = (a0 - a1).abs();
            if params.invert {
                v = 1.0 - v;
            }
            let a = sample(layer_alpha, x as f32, y as f32);
            v *= a;
            let op = f32::from(params.common.opacity) / 255.0;
            out[(y * wi + x) as usize] = (v * op * 255.0).round().clamp(0.0, 255.0) as u8;
        }
    }
    // Soften by size as simple box iterations (cheap stand-in for blur).
    let r = params.size.round().max(0.0) as i32;
    if r > 0 {
        let src = out.clone();
        for y in 0..hi {
            for x in 0..wi {
                let mut acc = 0u32;
                let mut cnt = 0u32;
                for dy in -r..=r {
                    for dx in -r..=r {
                        let sx = (x + dx).clamp(0, wi - 1);
                        let sy = (y + dy).clamp(0, hi - 1);
                        acc += u32::from(src[(sy * wi + sx) as usize]);
                        cnt += 1;
                    }
                }
                out[(y * wi + x) as usize] = (acc / cnt) as u8;
            }
        }
    }
    out
}

/// Pattern overlay: tile `pattern_rgba` with scale / angle / offset (**P3-05**).
///
/// - `scale` is percent (100 = 1:1 document px → pattern px).
/// - `angle_deg` rotates sample space before tiling (CCW).
/// - `offset` is document-space translation in px before scale/rotate.
///
/// Nearest-neighbour sample; alpha of pattern multiplies blend strength.
pub fn apply_pattern_overlay_rgba8(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    params: &PatternOverlayParams,
    pattern_rgba: Option<&[u8]>,
    pattern_w: u32,
    pattern_h: u32,
) {
    if !params.common.enabled {
        return;
    }
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 {
        return;
    }
    let op = f32::from(params.common.opacity) / 255.0;
    if let Some(pat) = pattern_rgba {
        if pattern_w == 0 || pattern_h == 0 {
            return;
        }
        let pw = pattern_w as f32;
        let ph = pattern_h as f32;
        let scale = (params.scale / 100.0).clamp(0.001, 100.0);
        let inv_s = 1.0 / scale;
        let ang = params.angle_deg.to_radians();
        let (cos_a, sin_a) = (ang.cos(), ang.sin());
        let ox = params.offset[0];
        let oy = params.offset[1];
        for y in 0..h as i32 {
            for x in 0..w as i32 {
                let i = (y * w as i32 + x) as usize;
                let o = i * 4;
                if rgba[o + 3] == 0 {
                    continue;
                }
                // Document → pattern UV (offset, rotate, scale).
                let dx = x as f32 - ox;
                let dy = y as f32 - oy;
                let rx = dx * cos_a - dy * sin_a;
                let ry = dx * sin_a + dy * cos_a;
                let mut u = rx * inv_s;
                let mut v = ry * inv_s;
                // rem_euclid into [0, pw) / [0, ph)
                u = u.rem_euclid(pw);
                v = v.rem_euclid(ph);
                let px = (u.floor() as u32).min(pattern_w.saturating_sub(1));
                let py = (v.floor() as u32).min(pattern_h.saturating_sub(1));
                let po = ((py * pattern_w + px) * 4) as usize;
                if po + 3 >= pat.len() {
                    continue;
                }
                let pa = f32::from(pat[po + 3]) / 255.0;
                let blend = op * pa;
                if blend <= 0.0 {
                    continue;
                }
                for c in 0..3 {
                    let src = f32::from(pat[po + c]);
                    let dst = f32::from(rgba[o + c]);
                    rgba[o + c] = (dst * (1.0 - blend) + src * blend)
                        .round()
                        .clamp(0.0, 255.0) as u8;
                }
            }
        }
    }
    // No pattern bound: no-op (caller may fall back via define pattern).
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn color_overlay_tints() {
        let w = 2u32;
        let h = 1u32;
        let mut rgba = vec![0u8, 0, 0, 255, 10, 10, 10, 255];
        apply_color_overlay_rgba8(
            &mut rgba,
            w,
            h,
            &ColorOverlayParams {
                common: EffectCommon {
                    enabled: true,
                    opacity: 255,
                    ..Default::default()
                },
                color: [255, 0, 0],
            },
        );
        assert_eq!(rgba[0], 255);
        assert_eq!(rgba[1], 0);
        assert_eq!(rgba[2], 0);
    }

    #[test]
    fn satin_zero_when_disabled() {
        let a = vec![255u8; 16];
        let mut p = SatinParams::default();
        p.common.enabled = false;
        let out = apply_satin_alpha(4, 4, &a, &p);
        assert!(out.iter().all(|&v| v == 0));
    }

    #[test]
    fn pattern_overlay_1x1_tiles_at_100_scale() {
        // 2×1 pattern R|G on opaque white leaf → x0 red, x1 green.
        let mut rgba = vec![255u8; 4 * 2 * 4];
        let pat = vec![255u8, 0, 0, 255, 0, 255, 0, 255];
        let mut p = PatternOverlayParams::default();
        p.common.enabled = true;
        p.common.opacity = 255;
        p.scale = 100.0;
        apply_pattern_overlay_rgba8(&mut rgba, 4, 2, &p, Some(&pat), 2, 1);
        assert!(rgba[0] > 200 && rgba[1] < 50, "x0 red {:?}", &rgba[0..4]);
        assert!(
            rgba[4 + 1] > 200 && rgba[4] < 50,
            "x1 green {:?}",
            &rgba[4..8]
        );
    }

    #[test]
    fn pattern_overlay_200_scale_stretches_tile() {
        // scale 200% → each pattern pixel covers 2 doc px; x0 and x1 both red.
        let mut rgba = vec![255u8; 4 * 1 * 4];
        let pat = vec![255u8, 0, 0, 255, 0, 255, 0, 255];
        let mut p = PatternOverlayParams::default();
        p.common.enabled = true;
        p.common.opacity = 255;
        p.scale = 200.0;
        apply_pattern_overlay_rgba8(&mut rgba, 4, 1, &p, Some(&pat), 2, 1);
        assert!(rgba[0] > 200 && rgba[1] < 50, "x0 red");
        assert!(
            rgba[4] > 200 && rgba[5] < 50,
            "x1 still red at 200% scale {:?}",
            &rgba[4..8]
        );
        // x2 should be green (second pattern cell after stretch)
        assert!(
            rgba[8 + 1] > 200 && rgba[8] < 50,
            "x2 green {:?}",
            &rgba[8..12]
        );
    }

    #[test]
    fn pattern_overlay_offset_shifts_phase() {
        // offset +1 x on 2-wide R|G → x0 samples green (was red at 0).
        let mut rgba = vec![255u8; 2 * 1 * 4];
        let pat = vec![255u8, 0, 0, 255, 0, 255, 0, 255];
        let mut p = PatternOverlayParams::default();
        p.common.enabled = true;
        p.common.opacity = 255;
        p.scale = 100.0;
        p.offset = [1.0, 0.0];
        apply_pattern_overlay_rgba8(&mut rgba, 2, 1, &p, Some(&pat), 2, 1);
        assert!(
            rgba[1] > 200 && rgba[0] < 50,
            "offset phase → green at x0 {:?}",
            &rgba[0..4]
        );
    }

    #[test]
    fn pattern_overlay_transparent_pattern_alpha_skips() {
        let mut rgba = vec![10u8, 20, 30, 255];
        let pat = vec![255u8, 0, 0, 0]; // fully transparent pattern
        let mut p = PatternOverlayParams::default();
        p.common.enabled = true;
        p.common.opacity = 255;
        apply_pattern_overlay_rgba8(&mut rgba, 1, 1, &p, Some(&pat), 1, 1);
        assert_eq!(&rgba[0..3], &[10, 20, 30]);
    }
}
