//! Effect expansion rules — **P3-02**, `05` §8.4.
//!
//! `writeExpand` grows the dirty rect the effect paints outside the layer.
//! `readExpand` is how much valid input alpha is required (inner effects: write=0).

#![allow(missing_docs)]

use super::engine::LayerStyle;
use super::shadow::shadow_offset;
use super::stroke::StrokePosition;

/// Isotropic + optional directional bias for exterior shadows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct EffectExpand {
    /// Uniform padding on all sides (document px, mip 0).
    pub write: i32,
    /// Extra input padding (inner effects / blur gather).
    pub read: i32,
    /// Additional +x / +y bias for directional effects (may be negative).
    pub bias_x: i32,
    pub bias_y: i32,
}

impl EffectExpand {
    #[must_use]
    pub const fn zero() -> Self {
        Self {
            write: 0,
            read: 0,
            bias_x: 0,
            bias_y: 0,
        }
    }

    /// Merge by taking component-wise max of write/read and extreme bias.
    #[must_use]
    pub fn merge(self, o: Self) -> Self {
        Self {
            write: self.write.max(o.write),
            read: self.read.max(o.read),
            bias_x: if self.bias_x.abs() >= o.bias_x.abs() {
                self.bias_x
            } else {
                o.bias_x
            },
            bias_y: if self.bias_y.abs() >= o.bias_y.abs() {
                self.bias_y
            } else {
                o.bias_y
            },
        }
    }

    /// Total isotropic write radius (ignores directional bias extremes).
    #[must_use]
    pub fn write_radius(self) -> i32 {
        let bias = self.bias_x.abs().max(self.bias_y.abs());
        self.write.max(bias)
    }
}

/// σ support for truncated Gaussian ≈ `ceil(3σ)` (`05` §8.4 / §12.4).
#[inline]
fn sigma_support(sigma: f32) -> i32 {
    if sigma <= 0.0 {
        0
    } else {
        (3.0 * sigma).ceil() as i32
    }
}

/// Map Photoshop-ish size (blur radius px) → σ. OQ-05-12: treat size as σ for now.
#[inline]
fn size_as_sigma(size: f32) -> f32 {
    size.max(0.0)
}

/// Spread/choke percent 0..100 → extra hard-edge pixels ≈ size * p/100.
#[inline]
fn spread_px(size: f32, percent: f32) -> i32 {
    let p = percent.clamp(0.0, 100.0) / 100.0;
    (size.max(0.0) * p).ceil() as i32
}

/// Aggregate expand for a full layer style (`05` §8.4 table).
#[must_use]
pub fn layer_style_expand(style: &LayerStyle) -> EffectExpand {
    if !style.enabled {
        return EffectExpand::zero();
    }
    let s = style.scale_mul();
    let mut acc = EffectExpand::zero();

    for d in &style.drop_shadow {
        if !d.common.enabled {
            continue;
        }
        let sigma = size_as_sigma(d.size * s);
        let dist = d.distance * s;
        let sp = spread_px(d.size * s, d.spread);
        let support = sigma_support(sigma);
        let write = support + dist.ceil() as i32 + sp;
        let (ox, oy) = shadow_offset(d.angle_deg, dist);
        acc = acc.merge(EffectExpand {
            write,
            read: support + sp,
            bias_x: ox.round() as i32,
            bias_y: oy.round() as i32,
        });
    }

    for d in &style.inner_shadow {
        if !d.common.enabled {
            continue;
        }
        // writeExpand = 0 — clipped to layer alpha
        let sigma = size_as_sigma(d.size * s);
        let sp = spread_px(d.size * s, d.choke);
        let support = sigma_support(sigma) + sp;
        acc = acc.merge(EffectExpand {
            write: 0,
            read: support + (d.distance * s).ceil() as i32,
            bias_x: 0,
            bias_y: 0,
        });
    }

    if let Some(g) = &style.outer_glow
        && g.base.common.enabled
    {
        let sigma = size_as_sigma(g.base.size * s);
        let sp = spread_px(g.base.size * s, g.spread);
        let support = sigma_support(sigma) + sp;
        acc = acc.merge(EffectExpand {
            write: support,
            read: support,
            bias_x: 0,
            bias_y: 0,
        });
    }

    if let Some(g) = &style.inner_glow
        && g.base.common.enabled
    {
        let sigma = size_as_sigma(g.base.size * s);
        let sp = spread_px(g.base.size * s, g.choke);
        let support = sigma_support(sigma) + sp;
        acc = acc.merge(EffectExpand {
            write: 0,
            read: support,
            bias_x: 0,
            bias_y: 0,
        });
    }

    if let Some(sat) = &style.satin
        && sat.common.enabled
    {
        let r = (sat.distance * s).ceil() as i32 + (sat.size * s).ceil() as i32;
        acc = acc.merge(EffectExpand {
            write: 0,
            read: r,
            bias_x: 0,
            bias_y: 0,
        });
    }

    // Overlays: write=0, read=0
    for st in &style.stroke {
        if !st.common.enabled {
            continue;
        }
        let w = (st.size * s).ceil() as i32;
        let (write, read) = match st.position {
            StrokePosition::Outside => (w, w),
            StrokePosition::Inside => (0, w),
            StrokePosition::Center => ((w + 1) / 2, w),
        };
        acc = acc.merge(EffectExpand {
            write,
            read,
            bias_x: 0,
            bias_y: 0,
        });
    }

    if let Some(b) = &style.bevel_emboss
        && b.common.enabled
    {
        let z = (b.size * s).ceil() as i32;
        let soft = sigma_support(b.soften * s);
        let r = z + soft;
        acc = acc.merge(EffectExpand {
            write: r, // Outer Bevel worst-case
            read: r,
            bias_x: 0,
            bias_y: 0,
        });
    }

    acc
}

/// Max isotropic write-expand in document px.
#[must_use]
pub fn write_expand_px(style: &LayerStyle) -> i32 {
    layer_style_expand(style).write_radius()
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;
    use crate::style::engine::{EffectCommon, LayerStyle};
    use crate::style::shadow::DropShadowParams;
    use crate::style::stroke::{StrokeParams, StrokePosition};

    #[test]
    fn drop_shadow_write_grows() {
        let s = LayerStyle::with_drop_shadow(DropShadowParams {
            common: EffectCommon::default(),
            distance: 10.0,
            size: 4.0,
            spread: 0.0,
            ..Default::default()
        });
        let e = layer_style_expand(&s);
        // ceil(3*4)+ceil(10) = 12+10 = 22
        assert!(e.write >= 22, "write={}", e.write);
        assert!(e.write_radius() >= 22);
    }

    #[test]
    fn inner_shadow_write_zero() {
        let mut s = LayerStyle::default();
        s.inner_shadow
            .push(crate::style::shadow::InnerShadowParams {
                common: EffectCommon::default(),
                size: 8.0,
                choke: 0.0,
                distance: 5.0,
                ..Default::default()
            });
        let e = layer_style_expand(&s);
        assert_eq!(e.write, 0);
        assert!(e.read >= 5);
    }

    #[test]
    fn stroke_outside_expands() {
        let mut s = LayerStyle::default();
        s.stroke.push(StrokeParams {
            common: EffectCommon::default(),
            size: 6.0,
            position: StrokePosition::Outside,
            ..Default::default()
        });
        assert_eq!(layer_style_expand(&s).write, 6);
    }

    #[test]
    fn disabled_master_zero() {
        let mut s = LayerStyle::with_drop_shadow(DropShadowParams::default());
        s.enabled = false;
        assert_eq!(write_expand_px(&s), 0);
    }
}
