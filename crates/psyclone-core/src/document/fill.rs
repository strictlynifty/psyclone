//! Fill layers — **P2-11**, `01` §2.1.
//!
//! Solid colour and gradient fill content (parametric, not pixels).
#![allow(clippy::indexing_slicing)]

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

/// Solid colour fill (straight sRGB 0..=255).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct SolidColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

impl Default for SolidColor {
    fn default() -> Self {
        Self {
            r: 255,
            g: 255,
            b: 255,
            a: 255,
        }
    }
}

/// Gradient stop.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct GradientStop {
    /// 0..=1 along the gradient.
    pub t: f32,
    pub color: SolidColor,
}

/// Gradient style.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GradientStyle {
    Linear,
    Radial,
    Angle,
    Reflected,
    Diamond,
}

/// Gradient fill definition.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct GradientFill {
    pub style: GradientStyle,
    pub angle_deg: f32,
    pub scale: f32,
    pub stops: Vec<GradientStop>,
}

impl Default for GradientFill {
    fn default() -> Self {
        Self {
            style: GradientStyle::Linear,
            angle_deg: 90.0,
            scale: 1.0,
            stops: vec![
                GradientStop {
                    t: 0.0,
                    color: SolidColor {
                        r: 0,
                        g: 0,
                        b: 0,
                        a: 255,
                    },
                },
                GradientStop {
                    t: 1.0,
                    color: SolidColor::default(),
                },
            ],
        }
    }
}

/// Fill layer content.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum FillContent {
    Solid(SolidColor),
    Gradient(GradientFill),
}

/// Sample solid/gradient at document point in layer bounds [0,1]².
#[must_use]
pub fn sample_fill(fill: &FillContent, u: f32, v: f32) -> SolidColor {
    match fill {
        FillContent::Solid(c) => *c,
        FillContent::Gradient(g) => sample_gradient(g, u, v),
    }
}

fn sample_gradient(g: &GradientFill, u: f32, v: f32) -> SolidColor {
    let t = match g.style {
        GradientStyle::Linear => {
            let rad = g.angle_deg.to_radians();
            (u * rad.cos() + v * rad.sin()).clamp(0.0, 1.0)
        }
        GradientStyle::Radial => {
            let dx = u - 0.5;
            let dy = v - 0.5;
            ((dx * dx + dy * dy).sqrt() * 2.0 * g.scale).clamp(0.0, 1.0)
        }
        _ => u.clamp(0.0, 1.0),
    };
    lerp_stops(&g.stops, t)
}

fn lerp_stops(stops: &[GradientStop], t: f32) -> SolidColor {
    if stops.is_empty() {
        return SolidColor::default();
    }
    if stops.len() == 1 {
        return stops[0].color;
    }
    let mut sorted = stops.to_vec();
    sorted.sort_by(|a, b| a.t.partial_cmp(&b.t).unwrap_or(std::cmp::Ordering::Equal));
    if t <= sorted[0].t {
        return sorted[0].color;
    }
    for w in sorted.windows(2) {
        let a = w[0];
        let b = w[1];
        if t <= b.t {
            let u = ((t - a.t) / (b.t - a.t).max(1e-6)).clamp(0.0, 1.0);
            return lerp_color(a.color, b.color, u);
        }
    }
    sorted.last().map(|s| s.color).unwrap_or_default()
}

fn lerp_color(a: SolidColor, b: SolidColor, t: f32) -> SolidColor {
    let f = |x: u8, y: u8| ((x as f32) * (1.0 - t) + (y as f32) * t).round() as u8;
    SolidColor {
        r: f(a.r, b.r),
        g: f(a.g, b.g),
        b: f(a.b, b.b),
        a: f(a.a, b.a),
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn solid_samples_constant() {
        let c = SolidColor {
            r: 10,
            g: 20,
            b: 30,
            a: 255,
        };
        assert_eq!(sample_fill(&FillContent::Solid(c), 0.2, 0.8), c);
    }

    #[test]
    fn gradient_endpoints() {
        let g = GradientFill::default();
        let a = sample_fill(&FillContent::Gradient(g.clone()), 0.0, 0.0);
        let b = sample_fill(&FillContent::Gradient(g), 1.0, 1.0);
        assert_eq!(a.r, 0);
        assert_eq!(b.r, 255);
    }
}