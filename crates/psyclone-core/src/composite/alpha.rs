//! The alpha chain — **P1-17**, `05` §3, §6.1.
//!
//! ```text
//! α_shape   = pixelAlpha × layerMask' × vectorMask' × clipShape
//! α_opacity = fillOpacity × layerOpacity
//! α_s       = α_shape × α_opacity × blendIf
//! ```
//!
//! All inputs are `[0,1]`. Rounding happens only at final output.

/// Inputs to the alpha chain for one sample (already feathered/density-mapped).
#[derive(Debug, Clone, Copy)]
pub struct AlphaInputs {
    pub pixel_alpha: f32,
    pub layer_mask: f32,
    pub vector_mask: f32,
    pub clip_shape: f32,
    /// Layer opacity 0..=1 (after pass-through distribution).
    pub layer_opacity: f32,
    /// Fill opacity 0..=1.
    pub fill_opacity: f32,
    /// Blend-if factor 0..=1 (1 = no restriction).
    pub blend_if: f32,
    /// `tsly`: when false, pixel alpha moves from shape into opacity (`05` §6.1).
    pub transparency_shapes_layer: bool,
}

impl Default for AlphaInputs {
    fn default() -> Self {
        Self {
            pixel_alpha: 1.0,
            layer_mask: 1.0,
            vector_mask: 1.0,
            clip_shape: 1.0,
            layer_opacity: 1.0,
            fill_opacity: 1.0,
            blend_if: 1.0,
            transparency_shapes_layer: true,
        }
    }
}

/// Separated shape / opacity / total source alpha.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AlphaChain {
    pub shape: f32,
    pub opacity: f32,
    /// `α_s` — total effective source alpha for the compositing equation.
    pub source: f32,
}

/// Evaluate the normative alpha chain (`05` §6.1).
#[must_use]
pub fn alpha_chain(i: AlphaInputs) -> AlphaChain {
    let pa = clamp01(i.pixel_alpha);
    let lm = clamp01(i.layer_mask);
    let vm = clamp01(i.vector_mask);
    let cs = clamp01(i.clip_shape);
    let lo = clamp01(i.layer_opacity);
    let fo = clamp01(i.fill_opacity);
    let bi = clamp01(i.blend_if);

    let (shape, opacity) = if i.transparency_shapes_layer {
        // pixel alpha in shape
        let shape = pa * lm * vm * cs;
        let opacity = fo * lo;
        (shape, opacity)
    } else {
        // tsly=0: pixel alpha routes into opacity (`05` §4.8 / §6.1)
        let shape = lm * vm * cs;
        let opacity = fo * lo * pa;
        (shape, opacity)
    };

    let source = clamp01(shape * opacity * bi);
    AlphaChain {
        shape: clamp01(shape),
        opacity: clamp01(opacity),
        source,
    }
}

/// Mask density remap after feather (`05` §6.2): `m' = 1 − d·(1 − m_f)`, `d = D/255`.
#[must_use]
pub fn apply_density(mask_feathered: f32, density_u8: u8) -> f32 {
    let d = f32::from(density_u8) / 255.0;
    let m = clamp01(mask_feathered);
    clamp01(1.0 - d * (1.0 - m))
}

/// Blend-if factor for one range (`05` §6.3), `v` and range edges in `[0,1]`.
#[must_use]
pub fn blend_if_factor(v: f32, black_lo: f32, black_hi: f32, white_lo: f32, white_hi: f32) -> f32 {
    let v = clamp01(v);
    let k_lo = if v <= black_lo {
        0.0
    } else if v >= black_hi {
        1.0
    } else {
        let den = (black_hi - black_lo).max(1e-6);
        (v - black_lo) / den
    };
    let k_hi = if v >= white_hi {
        0.0
    } else if v <= white_lo {
        1.0
    } else {
        let den = (white_hi - white_lo).max(1e-6);
        (white_hi - v) / den
    };
    clamp01(k_lo * k_hi)
}

#[inline]
fn clamp01(x: f32) -> f32 {
    x.clamp(0.0, 1.0)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn full_opaque_is_one() {
        let a = alpha_chain(AlphaInputs::default());
        assert!((a.source - 1.0).abs() < 1e-6);
    }

    #[test]
    fn multiplicative_chain() {
        let a = alpha_chain(AlphaInputs {
            pixel_alpha: 0.5,
            layer_mask: 0.5,
            layer_opacity: 0.5,
            fill_opacity: 1.0,
            ..Default::default()
        });
        // shape = 0.5*0.5*1*1 = 0.25; opacity = 1*0.5 = 0.5; source = 0.125
        assert!((a.shape - 0.25).abs() < 1e-6);
        assert!((a.opacity - 0.5).abs() < 1e-6);
        assert!((a.source - 0.125).abs() < 1e-6);
    }

    #[test]
    fn density_full_is_identity() {
        assert!((apply_density(0.3, 255) - 0.3).abs() < 1e-6);
    }

    #[test]
    fn density_zero_disables_mask() {
        assert!((apply_density(0.0, 0) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn blend_if_default_is_one() {
        // blackLo=blackHi=0, whiteLo=whiteHi=1 → always 1 for v in (0,1)
        assert!((blend_if_factor(0.5, 0.0, 0.0, 1.0, 1.0) - 1.0).abs() < 1e-6);
    }
}
