//! Outer / Inner glow — **P3-04**.
//!
//! Softer = blur; Precise = distance-transform style (approximated by hard threshold + blur).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use serde::{Deserialize, Serialize};

use super::engine::EffectCommon;
use super::shadow::{
    DropShadowParams, InnerShadowParams, apply_drop_shadow_alpha, apply_inner_shadow_alpha,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GlowTechnique {
    Softer,
    Precise,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GlowSource {
    Center,
    Edge,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlowParams {
    #[serde(flatten)]
    pub common: EffectCommon,
    pub color: [u8; 3],
    pub technique: GlowTechnique,
    pub size: f32,
    /// Percent 1..100.
    pub range: f32,
    pub jitter: f32,
    pub noise: f32,
}

impl Default for GlowParams {
    fn default() -> Self {
        Self {
            common: EffectCommon {
                enabled: true,
                blend_mode: crate::document::BlendMode::SCREEN,
                opacity: 191,
            },
            color: [255, 255, 190],
            technique: GlowTechnique::Softer,
            size: 5.0,
            range: 50.0,
            jitter: 0.0,
            noise: 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OuterGlowParams {
    #[serde(flatten)]
    pub base: GlowParams,
    /// Percent 0..100.
    pub spread: f32,
}

impl Default for OuterGlowParams {
    fn default() -> Self {
        Self {
            base: GlowParams::default(),
            spread: 0.0,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InnerGlowParams {
    #[serde(flatten)]
    pub base: GlowParams,
    /// Percent 0..100.
    pub choke: f32,
    pub glow_source: GlowSource,
}

impl Default for InnerGlowParams {
    fn default() -> Self {
        Self {
            base: GlowParams::default(),
            choke: 0.0,
            glow_source: GlowSource::Edge,
        }
    }
}

/// Outer glow alpha via drop-shadow machinery at distance 0.
#[must_use]
pub fn apply_outer_glow_alpha(
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &OuterGlowParams,
) -> Vec<u8> {
    let size = match params.base.technique {
        GlowTechnique::Softer => params.base.size,
        // Precise: smaller effective blur after harder edge.
        GlowTechnique::Precise => (params.base.size * 0.5).max(0.0),
    };
    let mut spread = params.spread;
    if params.base.technique == GlowTechnique::Precise {
        spread = (spread + 40.0).min(100.0);
    }
    let ds = DropShadowParams {
        common: EffectCommon {
            enabled: params.base.common.enabled,
            blend_mode: params.base.common.blend_mode,
            opacity: params.base.common.opacity,
        },
        angle_deg: 0.0,
        use_global_light: false,
        distance: 0.0,
        spread,
        size,
        color: params.base.color,
        layer_knocks_out: true,
        noise: params.base.noise,
    };
    apply_drop_shadow_alpha(w, h, layer_alpha, &ds)
}

/// Inner glow alpha via inner-shadow machinery at distance 0.
#[must_use]
pub fn apply_inner_glow_alpha(
    w: u32,
    h: u32,
    layer_alpha: &[u8],
    params: &InnerGlowParams,
) -> Vec<u8> {
    let size = match params.base.technique {
        GlowTechnique::Softer => params.base.size,
        GlowTechnique::Precise => (params.base.size * 0.5).max(0.0),
    };
    let mut choke = params.choke;
    if params.base.technique == GlowTechnique::Precise {
        choke = (choke + 40.0).min(100.0);
    }
    // Center source: glow from solid core — invert treatment by using full alpha as "edge from center".
    // Edge source (default): same as inner shadow.
    let alpha_src: Vec<u8> = match params.glow_source {
        GlowSource::Edge => layer_alpha.to_vec(),
        GlowSource::Center => {
            // Soft inverted core: treat translucent interiors as the source ring.
            layer_alpha
                .iter()
                .map(|&a| if a > 200 { 255 } else { a })
                .collect()
        }
    };
    let is = InnerShadowParams {
        common: EffectCommon {
            enabled: params.base.common.enabled,
            blend_mode: params.base.common.blend_mode,
            opacity: params.base.common.opacity,
        },
        angle_deg: 0.0,
        use_global_light: false,
        distance: 0.0,
        choke,
        size,
        color: params.base.color,
        noise: params.base.noise,
    };
    apply_inner_shadow_alpha(w, h, &alpha_src, &is)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn outer_glow_nonempty_on_shape() {
        let w = 8u32;
        let h = 8u32;
        let mut alpha = vec![0u8; 64];
        for y in 2..6 {
            for x in 2..6 {
                alpha[(y * 8 + x) as usize] = 255;
            }
        }
        let g = OuterGlowParams {
            base: GlowParams {
                common: EffectCommon {
                    enabled: true,
                    opacity: 255,
                    ..Default::default()
                },
                size: 2.0,
                ..Default::default()
            },
            spread: 0.0,
        };
        let out = apply_outer_glow_alpha(w, h, &alpha, &g);
        // Some exterior halo should exist outside the solid rect after blur.
        assert!(out.iter().any(|&a| a > 0));
    }

    #[test]
    fn serde_outer() {
        let p = OuterGlowParams::default();
        let j = serde_json::to_string(&p).unwrap();
        let _: OuterGlowParams = serde_json::from_str(&j).unwrap();
    }
}
