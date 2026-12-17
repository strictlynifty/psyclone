//! Style stack model — **P3-01**, `05` §12.2, `04` §3.8.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::bevel::BevelEmbossParams;
use super::glow::{InnerGlowParams, OuterGlowParams};
use super::overlay::{
    ColorOverlayParams, GradientOverlayParams, PatternOverlayParams, SatinParams,
};
use super::shadow::{DropShadowParams, InnerShadowParams};
use super::stroke::StrokeParams;
use crate::document::BlendMode;

/// Ordered effect kinds (Photoshop z-order simplified). See [`render_order`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum EffectKind {
    BevelEmboss,
    Stroke,
    InnerShadow,
    InnerGlow,
    Satin,
    ColorOverlay,
    GradientOverlay,
    PatternOverlay,
    OuterGlow,
    DropShadow,
}

/// Shared effect fields (`04` §3.8 `EffectCommon`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EffectCommon {
    pub enabled: bool,
    pub blend_mode: BlendMode,
    /// 0..=255.
    pub opacity: u8,
}

impl Default for EffectCommon {
    fn default() -> Self {
        Self {
            enabled: true,
            blend_mode: BlendMode::NORMAL,
            opacity: 255,
        }
    }
}

/// Full layer style — `04` §3.8 `LayerEffects`.
///
/// Multi-instance effects are `Vec`s (PSD `lfxs`).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LayerStyle {
    /// Master toggle.
    pub enabled: bool,
    /// Percent, 0..1000, default 100.
    pub scale: f32,
    pub drop_shadow: Vec<DropShadowParams>,
    pub inner_shadow: Vec<InnerShadowParams>,
    pub outer_glow: Option<OuterGlowParams>,
    pub inner_glow: Option<InnerGlowParams>,
    pub satin: Option<SatinParams>,
    pub color_overlay: Vec<ColorOverlayParams>,
    pub gradient_overlay: Vec<GradientOverlayParams>,
    pub pattern_overlay: Option<PatternOverlayParams>,
    pub stroke: Vec<StrokeParams>,
    /// Bevel params preserved for round-trip; Smooth-only eval is P3-08.
    pub bevel_emboss: Option<BevelEmbossParams>,
}

impl Default for LayerStyle {
    fn default() -> Self {
        Self {
            enabled: true,
            scale: 100.0,
            drop_shadow: Vec::new(),
            inner_shadow: Vec::new(),
            outer_glow: None,
            inner_glow: None,
            satin: None,
            color_overlay: Vec::new(),
            gradient_overlay: Vec::new(),
            pattern_overlay: None,
            stroke: Vec::new(),
            bevel_emboss: None,
        }
    }
}

/// Stack view for the compositor.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct EffectStack {
    pub style: LayerStyle,
}

impl LayerStyle {
    #[must_use]
    pub fn empty() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn with_drop_shadow(params: DropShadowParams) -> Self {
        Self {
            drop_shadow: vec![params],
            ..Self::default()
        }
    }

    /// True when any enabled exterior effect is present (needs write expand).
    #[must_use]
    pub fn has_exterior(&self) -> bool {
        if !self.enabled {
            return false;
        }
        self.drop_shadow.iter().any(|p| p.common.enabled)
            || self
                .outer_glow
                .as_ref()
                .is_some_and(|g| g.base.common.enabled)
            || self.stroke.iter().any(|s| {
                s.common.enabled
                    && matches!(
                        s.position,
                        super::stroke::StrokePosition::Outside
                            | super::stroke::StrokePosition::Center
                    )
            })
            || self
                .bevel_emboss
                .as_ref()
                .is_some_and(|b| b.common.enabled && b.size > 0.0)
    }

    /// Scale factor as a multiplier (1.0 = 100%).
    #[must_use]
    pub fn scale_mul(&self) -> f32 {
        (self.scale / 100.0).clamp(0.0, 10.0)
    }
}

/// Fixed render order, **topmost first** (`05` §12.2, OQ-05-13).
#[must_use]
pub fn render_order() -> [EffectKind; 10] {
    [
        EffectKind::BevelEmboss,
        EffectKind::Stroke,
        EffectKind::InnerShadow,
        EffectKind::InnerGlow,
        EffectKind::Satin,
        EffectKind::ColorOverlay,
        EffectKind::GradientOverlay,
        EffectKind::PatternOverlay,
        EffectKind::OuterGlow,
        EffectKind::DropShadow,
    ]
}

/// Fill opacity does **not** scale layer effects (`05` §12.2, `04` §4).
/// Only layer Opacity scales effects. Returns false always — documented predicate.
#[must_use]
pub const fn fill_scales_effects() -> bool {
    false
}

/// Conservative max write-expand for dirty rects (legacy helper; prefer [`super::expand`]).
#[must_use]
pub fn effect_expand_px(style: &LayerStyle) -> i32 {
    super::expand::write_expand_px(style)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::style::shadow::DropShadowParams;

    #[test]
    fn expand_accounts_for_shadow() {
        let s = LayerStyle::with_drop_shadow(DropShadowParams {
            common: EffectCommon {
                enabled: true,
                ..Default::default()
            },
            distance: 10.0,
            size: 5.0,
            ..Default::default()
        });
        assert!(effect_expand_px(&s) >= 15);
    }

    #[test]
    fn disabled_style_no_expand() {
        let mut s = LayerStyle::with_drop_shadow(DropShadowParams::default());
        s.enabled = false;
        assert_eq!(effect_expand_px(&s), 0);
    }

    #[test]
    fn fill_does_not_scale_effects() {
        assert!(!fill_scales_effects());
    }

    #[test]
    fn render_order_drop_shadow_last() {
        let o = render_order();
        assert_eq!(o[0], EffectKind::BevelEmboss);
        assert_eq!(o[9], EffectKind::DropShadow);
    }

    #[test]
    fn ten_effect_kinds_in_render_order() {
        // Exit #1 structural: all ten styles appear exactly once in render order.
        let o = render_order();
        assert_eq!(o.len(), 10);
        let mut seen = std::collections::HashSet::new();
        for k in o {
            assert!(seen.insert(k), "duplicate effect kind {k:?}");
        }
        assert!(seen.contains(&EffectKind::DropShadow));
        assert!(seen.contains(&EffectKind::Stroke));
        assert!(seen.contains(&EffectKind::ColorOverlay));
        assert!(seen.contains(&EffectKind::GradientOverlay));
        assert!(seen.contains(&EffectKind::OuterGlow));
        assert!(seen.contains(&EffectKind::InnerGlow));
        assert!(seen.contains(&EffectKind::InnerShadow));
        assert!(seen.contains(&EffectKind::Satin));
        assert!(seen.contains(&EffectKind::PatternOverlay));
        assert!(seen.contains(&EffectKind::BevelEmboss));
    }

    #[test]
    fn serde_roundtrip() {
        let s = LayerStyle::with_drop_shadow(DropShadowParams::default());
        let j = serde_json::to_string(&s).unwrap();
        let back: LayerStyle = serde_json::from_str(&j).unwrap();
        assert_eq!(s, back);
    }
}
