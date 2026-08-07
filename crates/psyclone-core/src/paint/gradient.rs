//! Gradient tool math — **P2-25**, `06` §4.8.
//!
//! Five styles + ordered dither option.

#![allow(missing_docs, clippy::indexing_slicing)]

use crate::document::{FillContent, GradientFill, GradientStyle, SolidColor, sample_fill};

/// Sample a gradient along a line from (x0,y0) to (x1,y1) at document point (x,y).
#[must_use]
pub fn sample_gradient_tool(
    fill: &GradientFill,
    x0: f32,
    y0: f32,
    x1: f32,
    y1: f32,
    x: f32,
    y: f32,
) -> SolidColor {
    let dx = x1 - x0;
    let dy = y1 - y0;
    let len2 = dx * dx + dy * dy;
    if len2 < 1e-8 {
        return fill.stops.first().map(|s| s.color).unwrap_or_default();
    }
    // Project onto gradient axis, map to 0..1 for linear; radial uses distance.
    let t = match fill.style {
        GradientStyle::Linear | GradientStyle::Reflected => {
            let t = ((x - x0) * dx + (y - y0) * dy) / len2;
            if fill.style == GradientStyle::Reflected {
                1.0 - (2.0 * t - 1.0).abs()
            } else {
                t
            }
        }
        GradientStyle::Radial | GradientStyle::Diamond => {
            let d = ((x - x0).powi(2) + (y - y0).powi(2)).sqrt();
            let r = len2.sqrt();
            d / r.max(1e-6)
        }
        GradientStyle::Angle => {
            let a0 = dy.atan2(dx);
            let a = (y - y0).atan2(x - x0);
            let mut d = (a - a0) / (std::f32::consts::TAU);
            if d < 0.0 {
                d += 1.0;
            }
            d
        }
    };
    sample_fill(
        &FillContent::Gradient(GradientFill {
            style: GradientStyle::Linear,
            angle_deg: 0.0,
            scale: 1.0,
            stops: fill.stops.clone(),
        }),
        t.clamp(0.0, 1.0),
        0.5,
    )
}

/// Ordered 4×4 Bayer dither threshold 0..1.
#[must_use]
pub fn bayer4(x: i32, y: i32) -> f32 {
    const M: [[u8; 4]; 4] = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
    ];
    let xi = (x.rem_euclid(4)) as usize;
    let yi = (y.rem_euclid(4)) as usize;
    f32::from(M[yi][xi]) / 16.0
}

/// Quantize channel with optional dither.
#[must_use]
pub fn dither_u8(v: f32, x: i32, y: i32, enable: bool) -> u8 {
    let t = if enable { bayer4(x, y) - 0.5 } else { 0.0 };
    ((v * 255.0) + t).round().clamp(0.0, 255.0) as u8
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::document::GradientFill;

    #[test]
    fn linear_endpoints() {
        let g = GradientFill::default();
        let a = sample_gradient_tool(&g, 0.0, 0.0, 100.0, 0.0, 0.0, 0.0);
        let b = sample_gradient_tool(&g, 0.0, 0.0, 100.0, 0.0, 100.0, 0.0);
        assert!(a.r < 32);
        assert!(b.r > 200);
    }
}