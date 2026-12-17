//! Drop / Inner shadow — **P3-03**, `01` §2.4, `05` §12.2.
//!
//! Algorithm: extract alpha → offset → threshold-then-blur for Spread/Choke →
//! Layer Knocks Out (drop only) → tint with colour × opacity.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)] // pixel loops after length checks

use serde::{Deserialize, Serialize};

use super::engine::EffectCommon;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DropShadowParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    /// Degrees; 0 = right, 90 = down (Photoshop convention simplified).
    pub angle_deg: f32,
    pub use_global_light: bool,
    pub distance: f32,
    /// Percent 0..100 (hardens edge before blur).
    pub spread: f32,
    /// Blur radius / σ in document px (OQ-05-12).
    pub size: f32,
    pub color: [u8; 3],
    pub layer_knocks_out: bool,
    pub noise: f32,
}

impl Default for DropShadowParams {
    fn default() -> Self {
        Self {
            common: EffectCommon {
                enabled: true,
                blend_mode: crate::document::BlendMode::MULTIPLY,
                opacity: 191, // ~75%
            },
            angle_deg: 120.0,
            use_global_light: true,
            distance: 5.0,
            spread: 0.0,
            size: 5.0,
            color: [0, 0, 0],
            layer_knocks_out: true,
            noise: 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InnerShadowParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub angle_deg: f32,
    pub use_global_light: bool,
    pub distance: f32,
    /// Percent 0..100.
    pub choke: f32,
    pub size: f32,
    pub color: [u8; 3],
    pub noise: f32,
}

impl Default for InnerShadowParams {
    fn default() -> Self {
        Self {
            common: EffectCommon {
                enabled: true,
                blend_mode: crate::document::BlendMode::MULTIPLY,
                opacity: 191,
            },
            angle_deg: 120.0,
            use_global_light: true,
            distance: 5.0,
            choke: 0.0,
            size: 5.0,
            color: [0, 0, 0],
            noise: 0.0,
        }
    }
}

/// Shadow offset in document pixels from angle + distance.
#[must_use]
pub fn shadow_offset(angle_deg: f32, distance: f32) -> (f32, f32) {
    let rad = angle_deg.to_radians();
    (distance * rad.cos(), distance * rad.sin())
}

/// Box-blur a single-channel `a8` buffer (separable).
fn blur_a8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32) {
    let n = (w as usize) * (h as usize);
    if src.len() < n || dst.len() < n {
        return;
    }
    if radius <= 0 {
        dst[..n].copy_from_slice(&src[..n]);
        return;
    }
    let mut tmp = vec![0u8; n];
    blur_a8_axis(w, h, src, &mut tmp, radius, true);
    blur_a8_axis(w, h, &tmp, dst, radius, false);
}

fn blur_a8_axis(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, horizontal: bool) {
    let w = w as i32;
    let h = h as i32;
    let r = radius;
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0u32;
            let mut count = 0u32;
            for d in -r..=r {
                let (sx, sy) = if horizontal {
                    ((x + d).clamp(0, w - 1), y)
                } else {
                    (x, (y + d).clamp(0, h - 1))
                };
                acc += u32::from(src[(sy * w + sx) as usize]);
                count += 1;
            }
            dst[(y * w + x) as usize] = (acc / count) as u8;
        }
    }
}

/// Threshold / dilate for Spread: raise mid-alphas toward solid before blur.
fn apply_spread_a8(alpha: &mut [u8], spread_pct: f32) {
    let t = (spread_pct.clamp(0.0, 100.0) / 100.0).clamp(0.0, 0.99);
    if t <= 0.0 {
        return;
    }
    // Map: values above (1-t) push toward 255; hard threshold at high spread.
    let thr = 1.0 - t;
    for a in alpha.iter_mut() {
        let v = f32::from(*a) / 255.0;
        let out = if v <= 0.0 {
            0.0
        } else if thr <= 0.0 {
            1.0
        } else {
            ((v / thr).min(1.0)).powf(1.0 - t * 0.5)
        };
        *a = (out * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

/// Sample alpha at fractional offset with bilinear clamp-to-edge.
fn sample_a8(w: i32, h: i32, src: &[u8], x: f32, y: f32) -> u8 {
    if w <= 0 || h <= 0 {
        return 0;
    }
    let x0 = x.floor() as i32;
    let y0 = y.floor() as i32;
    let fx = x - x0 as f32;
    let fy = y - y0 as f32;
    let get = |ix: i32, iy: i32| -> f32 {
        if ix < 0 || iy < 0 || ix >= w || iy >= h {
            0.0
        } else {
            f32::from(src[(iy * w + ix) as usize])
        }
    };
    let v00 = get(x0, y0);
    let v10 = get(x0 + 1, y0);
    let v01 = get(x0, y0 + 1);
    let v11 = get(x0 + 1, y0 + 1);
    let v0 = v00 * (1.0 - fx) + v10 * fx;
    let v1 = v01 * (1.0 - fx) + v11 * fx;
    (v0 * (1.0 - fy) + v1 * fy).round().clamp(0.0, 255.0) as u8
}

/// Build drop-shadow **alpha** mask from layer alpha.
///
/// `layer_alpha` is tightly packed a8, `w×h`. Output is same size, offset+blurred.
/// For production compositing the caller composites tinted shadow *under* the layer.
#[must_use]
pub fn apply_drop_shadow_alpha(
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &DropShadowParams,
) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut out = vec![0u8; n];
    if layer_alpha.len() < n || !params.common.enabled {
        return out;
    }
    let (dx, dy) = shadow_offset(params.angle_deg, params.distance);
    // Sample layer alpha from inverse offset so shadow is "behind" the shape.
    let mut shifted = vec![0u8; n];
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let sx = x as f32 - dx;
            let sy = y as f32 - dy;
            shifted[(y * wi + x) as usize] = sample_a8(wi, hi, layer_alpha, sx, sy);
        }
    }
    apply_spread_a8(&mut shifted, params.spread);
    let radius = params.size.round().max(0.0) as i32;
    blur_a8(w, h, &shifted, &mut out, radius);

    // Layer Knocks Out Drop Shadow: subtract layer alpha from shadow.
    if params.layer_knocks_out {
        for i in 0..n {
            let s = f32::from(out[i]) / 255.0;
            let a = f32::from(layer_alpha[i]) / 255.0;
            let v = (s * (1.0 - a)).clamp(0.0, 1.0);
            out[i] = (v * 255.0).round() as u8;
        }
    }

    // Apply effect opacity.
    let op = f32::from(params.common.opacity) / 255.0;
    if (op - 1.0).abs() > 1e-4 {
        for a in &mut out {
            *a = (f32::from(*a) * op).round().clamp(0.0, 255.0) as u8;
        }
    }
    out
}

/// Build inner-shadow **alpha** mask (clipped to layer alpha).
#[must_use]
pub fn apply_inner_shadow_alpha(
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &InnerShadowParams,
) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut out = vec![0u8; n];
    if layer_alpha.len() < n || !params.common.enabled {
        return out;
    }
    // Invert alpha, offset, choke, blur, then mask by layer alpha.
    let mut inv = vec![0u8; n];
    for i in 0..n {
        inv[i] = 255u8.saturating_sub(layer_alpha[i]);
    }
    let (dx, dy) = shadow_offset(params.angle_deg, params.distance);
    let mut shifted = vec![0u8; n];
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let sx = x as f32 - dx;
            let sy = y as f32 - dy;
            shifted[(y * wi + x) as usize] = sample_a8(wi, hi, &inv, sx, sy);
        }
    }
    apply_spread_a8(&mut shifted, params.choke);
    let radius = params.size.round().max(0.0) as i32;
    blur_a8(w, h, &shifted, &mut out, radius);

    // Clip to layer shape.
    for i in 0..n {
        let s = f32::from(out[i]) / 255.0;
        let a = f32::from(layer_alpha[i]) / 255.0;
        let v = (s * a).clamp(0.0, 1.0);
        out[i] = (v * 255.0).round() as u8;
    }

    let op = f32::from(params.common.opacity) / 255.0;
    if (op - 1.0).abs() > 1e-4 {
        for a in &mut out {
            *a = (f32::from(*a) * op).round().clamp(0.0, 255.0) as u8;
        }
    }
    out
}

/// Composite a tinted shadow into an RGBA8 buffer (straight alpha, under-layer).
pub fn composite_shadow_under_rgba8(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    shadow_a: &[u8],
    color: [u8; 3],
) {
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 || shadow_a.len() < n {
        return;
    }
    for i in 0..n {
        let sa = f32::from(shadow_a[i]) / 255.0;
        if sa <= 0.0 {
            continue;
        }
        let o = i * 4;
        let da = f32::from(rgba[o + 3]) / 255.0;
        // Source-over: shadow under existing content → existing over shadow.
        // Result = layer OVER shadow.
        let out_a = da + sa * (1.0 - da);
        if out_a <= 0.0 {
            continue;
        }
        for c in 0..3 {
            let sc = f32::from(color[c]) / 255.0;
            let dc = if da > 0.0 {
                f32::from(rgba[o + c]) / 255.0
            } else {
                0.0
            };
            // Straight: C = (Cs*αs*(1-αd) + Cd*αd) / αo  with layer on top of shadow
            // Here d = layer (existing), s = shadow beneath:
            // C = (Cd*αd + Cs*αs*(1-αd)) / αo
            let co = (dc * da + sc * sa * (1.0 - da)) / out_a;
            rgba[o + c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        rgba[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn zero_distance() {
        assert_eq!(shadow_offset(45.0, 0.0), (0.0, 0.0));
    }

    #[test]
    fn drop_shadow_knocks_out_center() {
        // Solid 4x4 opaque square in center of 8x8.
        let w = 8u32;
        let h = 8u32;
        let mut alpha = vec![0u8; 64];
        for y in 2..6 {
            for x in 2..6 {
                alpha[(y * 8 + x) as usize] = 255;
            }
        }
        let p = DropShadowParams {
            common: EffectCommon {
                enabled: true,
                opacity: 255,
                ..Default::default()
            },
            angle_deg: 0.0,
            distance: 0.0,
            size: 0.0,
            spread: 0.0,
            layer_knocks_out: true,
            ..Default::default()
        };
        let sh = apply_drop_shadow_alpha(w, h, &alpha, &p);
        // With zero offset, size 0, knock-out: solid interior should be ~0 shadow.
        assert_eq!(sh[(4 * 8 + 4) as usize], 0);
    }

    #[test]
    fn inner_shadow_zero_outside_shape() {
        let w = 4u32;
        let h = 4u32;
        let mut alpha = vec![0u8; 16];
        // only top-left 2x2 solid
        alpha[0] = 255;
        alpha[1] = 255;
        alpha[4] = 255;
        alpha[5] = 255;
        let p = InnerShadowParams {
            common: EffectCommon {
                enabled: true,
                opacity: 255,
                ..Default::default()
            },
            distance: 0.0,
            size: 1.0,
            choke: 0.0,
            ..Default::default()
        };
        let sh = apply_inner_shadow_alpha(w, h, &alpha, &p);
        // Outside shape must stay 0.
        assert_eq!(sh[15], 0);
    }

    #[test]
    fn serde_drop_shadow() {
        let p = DropShadowParams::default();
        let j = serde_json::to_string(&p).unwrap();
        let back: DropShadowParams = serde_json::from_str(&j).unwrap();
        assert_eq!(p, back);
    }
}
