//! Bevel and Emboss — **P3-08** approximate (Smooth technique only).
//!
//! Parameters preserved for round-trip; render is Smooth outer/inner only.
//! Chisel Hard/Soft are not implemented (MVP-0 demotion).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use serde::{Deserialize, Serialize};

use super::engine::EffectCommon;
use super::ops::GlobalLight;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BevelStyle {
    OuterBevel,
    InnerBevel,
    Emboss,
    PillowEmboss,
    StrokeEmboss,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BevelTechnique {
    Smooth,
    ChiselHard,
    ChiselSoft,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BevelDirection {
    Up,
    Down,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BevelEmbossParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub style: BevelStyle,
    pub technique: BevelTechnique,
    /// Percent 1..1000.
    pub depth: f32,
    pub direction: BevelDirection,
    pub size: f32,
    pub soften: f32,
    pub angle_deg: f32,
    pub use_global_light: bool,
    pub altitude_deg: f32,
    pub highlight_color: [u8; 3],
    pub highlight_opacity: u8,
    pub shadow_color: [u8; 3],
    pub shadow_opacity: u8,
}

impl Default for BevelEmbossParams {
    fn default() -> Self {
        Self {
            common: EffectCommon::default(),
            style: BevelStyle::InnerBevel,
            technique: BevelTechnique::Smooth,
            depth: 100.0,
            direction: BevelDirection::Up,
            size: 5.0,
            soften: 0.0,
            angle_deg: 120.0,
            use_global_light: true,
            altitude_deg: 30.0,
            highlight_color: [255, 255, 255],
            highlight_opacity: 191,
            shadow_color: [0, 0, 0],
            shadow_opacity: 191,
        }
    }
}

/// Approximate Smooth bevel: Sobel-ish height from alpha → shade with light vector.
/// Returns (highlight_a8, shadow_a8) clipped to layer alpha.
#[must_use]
pub fn apply_bevel_smooth_alpha(
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &BevelEmbossParams,
    light: GlobalLight,
) -> (Vec<u8>, Vec<u8>) {
    let n = (w as usize) * (h as usize);
    let mut hi = vec![0u8; n];
    let mut sh = vec![0u8; n];
    if !params.common.enabled || layer_alpha.len() < n {
        return (hi, sh);
    }
    // Only Smooth is rendered; other techniques return empty (params still stored).
    if params.technique != BevelTechnique::Smooth {
        return (hi, sh);
    }
    let angle = if params.use_global_light {
        light.angle_deg
    } else {
        params.angle_deg
    };
    let alt = if params.use_global_light {
        light.altitude_deg
    } else {
        params.altitude_deg
    };
    let ar = angle.to_radians();
    let al = alt.to_radians();
    // Light direction in 2D projection of altitude.
    let lx = ar.cos() * al.cos();
    let ly = ar.sin() * al.cos();
    let lz = al.sin().max(0.1);
    let depth = (params.depth / 100.0).clamp(0.0, 10.0);
    let size = params.size.max(1.0);
    let wi = w as i32;
    let hi_i = h as i32;
    let get = |x: i32, y: i32| -> f32 {
        if x < 0 || y < 0 || x >= wi || y >= hi_i {
            0.0
        } else {
            f32::from(layer_alpha[(y * wi + x) as usize]) / 255.0
        }
    };
    let dir_sign = match params.direction {
        BevelDirection::Up => 1.0,
        BevelDirection::Down => -1.0,
    };
    for y in 0..hi_i {
        for x in 0..wi {
            let a = get(x, y);
            if a <= 0.0 {
                continue;
            }
            // Gradient of alpha as height field.
            let dx = (get(x + 1, y) - get(x - 1, y)) * 0.5 * size;
            let dy = (get(x, y + 1) - get(x, y - 1)) * 0.5 * size;
            // Normal from height gradient.
            let nx = -dx * depth * dir_sign;
            let ny = -dy * depth * dir_sign;
            let nz = 1.0;
            let inv = (nx * nx + ny * ny + nz * nz).sqrt().max(1e-6);
            let ndotl = ((nx / inv) * lx + (ny / inv) * ly + (nz / inv) * lz).clamp(-1.0, 1.0);
            let mut lit = ndotl;
            // Emboss styles affect interior vs exterior — approximate.
            match params.style {
                BevelStyle::OuterBevel => {
                    // Prefer exterior ring: dampen deep interior.
                    if a > 0.95 {
                        lit *= 0.3;
                    }
                }
                BevelStyle::InnerBevel
                | BevelStyle::Emboss
                | BevelStyle::PillowEmboss
                | BevelStyle::StrokeEmboss => {}
            }
            let i = (y * wi + x) as usize;
            if lit > 0.0 {
                let v = lit * f32::from(params.highlight_opacity) / 255.0 * a;
                hi[i] = (v * 255.0).round().clamp(0.0, 255.0) as u8;
            } else {
                let v = (-lit) * f32::from(params.shadow_opacity) / 255.0 * a;
                sh[i] = (v * 255.0).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    // Soften by box blur if requested.
    let soft = params.soften.round().max(0.0) as i32;
    if soft > 0 {
        hi = box_blur_a8(w, h, &hi, soft);
        sh = box_blur_a8(w, h, &sh, soft);
    }
    (hi, sh)
}

fn box_blur_a8(w: u32, h: u32, src: &[u8], radius: i32) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut tmp = vec![0u8; n];
    let mut dst = vec![0u8; n];
    let wi = w as i32;
    let hi = h as i32;
    let r = radius;
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sx = (x + d).clamp(0, wi - 1);
                acc += u32::from(src[(y * wi + sx) as usize]);
                c += 1;
            }
            tmp[(y * wi + x) as usize] = (acc / c) as u8;
        }
    }
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sy = (y + d).clamp(0, hi - 1);
                acc += u32::from(tmp[(sy * wi + x) as usize]);
                c += 1;
            }
            dst[(y * wi + x) as usize] = (acc / c) as u8;
        }
    }
    dst
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn smooth_produces_shading() {
        let w = 16u32;
        let h = 16u32;
        let mut alpha = vec![0u8; 256];
        for y in 4..12 {
            for x in 4..12 {
                alpha[(y * 16 + x) as usize] = 255;
            }
        }
        let p = BevelEmbossParams {
            common: EffectCommon {
                enabled: true,
                ..Default::default()
            },
            technique: BevelTechnique::Smooth,
            size: 3.0,
            depth: 200.0,
            ..Default::default()
        };
        let (hi, sh) = apply_bevel_smooth_alpha(w, h, &alpha, &p, GlobalLight::default());
        assert!(hi.iter().any(|&v| v > 0) || sh.iter().any(|&v| v > 0));
    }

    #[test]
    fn chisel_not_rendered() {
        let alpha = vec![255u8; 16];
        let p = BevelEmbossParams {
            technique: BevelTechnique::ChiselHard,
            ..Default::default()
        };
        let (hi, sh) = apply_bevel_smooth_alpha(4, 4, &alpha, &p, GlobalLight::default());
        assert!(hi.iter().all(|&v| v == 0));
        assert!(sh.iter().all(|&v| v == 0));
    }
}
