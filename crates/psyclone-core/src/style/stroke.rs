//! Layer stroke via signed-distance-field style band — **P3-06**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use serde::{Deserialize, Serialize};

use super::engine::EffectCommon;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrokePosition {
    Outside,
    Inside,
    Center,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrokeFill {
    Color {
        color: [u8; 3],
    },
    /// Placeholder until gradient stroke is fully wired.
    GradientPlaceholder,
    PatternPlaceholder,
}

impl Default for StrokeFill {
    fn default() -> Self {
        Self::Color { color: [0, 0, 0] }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StrokeParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    /// px, 1..250.
    pub size: f32,
    pub position: StrokePosition,
    pub overprint: bool,
    pub fill: StrokeFill,
}

impl Default for StrokeParams {
    fn default() -> Self {
        Self {
            common: EffectCommon::default(),
            size: 3.0,
            position: StrokePosition::Outside,
            overprint: false,
            fill: StrokeFill::default(),
        }
    }
}

/// Write-expand for stroke position (`05` §8.4).
#[must_use]
pub fn stroke_write_expand(params: &StrokeParams) -> i32 {
    if !params.common.enabled {
        return 0;
    }
    let w = params.size.ceil() as i32;
    match params.position {
        StrokePosition::Outside => w,
        StrokePosition::Inside => 0,
        StrokePosition::Center => (w + 1) / 2,
    }
}

/// Approximate signed distance from alpha edge: positive outside, negative inside.
/// Uses a local 3×3 gradient / coverage heuristic (not a full EDT — good enough for thin strokes).
fn coverage_sdf(w: u32, h: u32, alpha: &[u8]) -> Vec<f32> {
    let n = (w as usize) * (h as usize);
    let mut sdf = vec![0.0f32; n];
    if alpha.len() < n {
        return sdf;
    }
    let wi = w as i32;
    let hi = h as i32;
    // Multi-pass chamfer approx for distance to opposite region.
    const INF: f32 = 1.0e6;
    for i in 0..n {
        let a = f32::from(alpha[i]) / 255.0;
        // Inside solid → negative distance seed; outside → positive.
        if a >= 0.5 {
            sdf[i] = -(1.0 - a); // near 0 inside
        } else {
            sdf[i] = a + 0.01; // near 0 outside (will grow)
        }
    }
    // Forward pass
    for y in 0..hi {
        for x in 0..wi {
            let i = (y * wi + x) as usize;
            let mut d = sdf[i];
            if x > 0 {
                d = d.min(sdf[(y * wi + x - 1) as usize] + 1.0);
            }
            if y > 0 {
                d = d.min(sdf[((y - 1) * wi + x) as usize] + 1.0);
            }
            if x > 0 && y > 0 {
                d = d.min(sdf[((y - 1) * wi + x - 1) as usize] + 1.414);
            }
            if x + 1 < wi && y > 0 {
                d = d.min(sdf[((y - 1) * wi + x + 1) as usize] + 1.414);
            }
            sdf[i] = d;
        }
    }
    // Backward pass
    for y in (0..hi).rev() {
        for x in (0..wi).rev() {
            let i = (y * wi + x) as usize;
            let mut d = sdf[i];
            if x + 1 < wi {
                d = d.min(sdf[(y * wi + x + 1) as usize] + 1.0);
            }
            if y + 1 < hi {
                d = d.min(sdf[((y + 1) * wi + x) as usize] + 1.0);
            }
            if x + 1 < wi && y + 1 < hi {
                d = d.min(sdf[((y + 1) * wi + x + 1) as usize] + 1.414);
            }
            if x > 0 && y + 1 < hi {
                d = d.min(sdf[((y + 1) * wi + x - 1) as usize] + 1.414);
            }
            sdf[i] = d;
        }
    }
    // Restore sign from alpha.
    for i in 0..n {
        let inside = alpha[i] >= 128;
        let mag = sdf[i].abs().min(INF);
        sdf[i] = if inside { -mag } else { mag };
    }
    sdf
}

/// Build stroke coverage alpha (a8) from layer alpha.
#[must_use]
pub fn apply_stroke_alpha(w: u32, h: u32, layer_alpha: &[u8], params: &StrokeParams) -> Vec<u8> {
    let n = (w as usize) * (h as usize);
    let mut out = vec![0u8; n];
    if !params.common.enabled || layer_alpha.len() < n || params.size <= 0.0 {
        return out;
    }
    let sdf = coverage_sdf(w, h, layer_alpha);
    let half = params.size * 0.5;
    let (lo, hi) = match params.position {
        // Outside: band in (0, size]
        StrokePosition::Outside => (0.0, params.size),
        // Inside: band in [-size, 0]
        StrokePosition::Inside => (-params.size, 0.0),
        // Center: [-half, +half]
        StrokePosition::Center => (-half, half),
    };
    let op = f32::from(params.common.opacity) / 255.0;
    for i in 0..n {
        let d = sdf[i];
        // Soft edge of ~1px at band boundaries.
        let cov = if d >= lo && d <= hi {
            1.0
        } else {
            let edge = 1.0;
            if d < lo {
                (1.0 - (lo - d) / edge).clamp(0.0, 1.0)
            } else {
                (1.0 - (d - hi) / edge).clamp(0.0, 1.0)
            }
        };
        out[i] = (cov * op * 255.0).round().clamp(0.0, 255.0) as u8;
    }
    out
}

/// Paint stroke colour into RGBA8 (source-over on existing).
pub fn apply_stroke_rgba8(
    rgba: &mut [u8],
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &StrokeParams,
) {
    let stroke_a = apply_stroke_alpha(w, h, layer_alpha, params);
    let color = match params.fill {
        StrokeFill::Color { color } => color,
        _ => [0, 0, 0],
    };
    let n = (w as usize) * (h as usize);
    if rgba.len() < n * 4 {
        return;
    }
    for i in 0..n {
        let sa = f32::from(stroke_a[i]) / 255.0;
        if sa <= 0.0 {
            continue;
        }
        let o = i * 4;
        let da = f32::from(rgba[o + 3]) / 255.0;
        let out_a = sa + da * (1.0 - sa);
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
            let co = (sc * sa + dc * da * (1.0 - sa)) / out_a;
            rgba[o + c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        rgba[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::style::engine::EffectCommon;

    #[test]
    fn outside_writes_expand() {
        let p = StrokeParams {
            size: 4.0,
            position: StrokePosition::Outside,
            ..Default::default()
        };
        assert_eq!(stroke_write_expand(&p), 4);
    }

    #[test]
    fn stroke_marks_boundary() {
        let w = 8u32;
        let h = 8u32;
        let mut alpha = vec![0u8; 64];
        for y in 2..6 {
            for x in 2..6 {
                alpha[(y * 8 + x) as usize] = 255;
            }
        }
        let p = StrokeParams {
            common: EffectCommon {
                enabled: true,
                opacity: 255,
                ..Default::default()
            },
            size: 1.0,
            position: StrokePosition::Outside,
            ..Default::default()
        };
        let s = apply_stroke_alpha(w, h, &alpha, &p);
        assert!(s.iter().any(|&a| a > 0));
    }
}
