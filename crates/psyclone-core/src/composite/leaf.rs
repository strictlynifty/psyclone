//! Leaf rasterization with layer styles â€” **P3 wire-in**, `05` section 12.1â€“12.2.
//!
//! Takes straight RGBA8 layer pixels (already fill-composited) and applies the
//! layer's effect stack before the page blend step.

#![allow(missing_docs)]

use crate::document::Layer;
use crate::style::apply_layer_style_rgba8;
use crate::style::ops::GlobalLight;
use crate::style::LayerStyle;

/// Inputs for a leaf style pass.
#[derive(Debug, Clone, Copy, Default)]
pub struct LeafStyleContext {
    pub width: u32,
    pub height: u32,
    pub light: GlobalLight,
}



/// Apply layer styles to leaf RGBA8 if the layer has an enabled style.
///
/// Fill opacity is assumed already applied to `rgba` (effects ignore fill).
pub fn rasterize_leaf_with_styles(
    layer: &Layer,
    rgba: &mut [u8],
    ctx: LeafStyleContext,
) {
    if ctx.width == 0 || ctx.height == 0 {
        return;
    }
    let Some(style) = layer.effects.as_deref() else {
        return;
    };
    if !style.enabled {
        return;
    }
    apply_layer_style_rgba8(rgba, ctx.width, ctx.height, style, ctx.light);
}

/// Same as [`rasterize_leaf_with_styles`] but with an explicit style ref.
pub fn apply_style_to_leaf_rgba8(
    rgba: &mut [u8],
    width: u32,
    height: u32,
    style: &LayerStyle,
    light: GlobalLight,
) {
    if !style.enabled || width == 0 || height == 0 {
        return;
    }
    apply_layer_style_rgba8(rgba, width, height, style, light);
}

/// Expand dirty rect for a leaf using its style write-expand.
#[must_use]
pub fn leaf_dirty_expand_px(layer: &Layer) -> i32 {
    layer
        .effects
        .as_ref()
        .map(|s| crate::style::write_expand_px(s))
        .unwrap_or(0)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::document::{first_frac, Layer};
    use crate::style::engine::{EffectCommon, LayerStyle};
    use crate::style::shadow::DropShadowParams;
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{LayerId, LayerPosition, Ulid};

    fn test_layer(style: Option<LayerStyle>) -> Layer {
        let mut layer = Layer::pixel(
            LayerId(Ulid::from_parts(1, 1).unwrap()),
            LayerPosition::new(None, first_frac().unwrap()),
            "L",
            TileStoreId(0),
        );
        layer.effects = style.map(Box::new);
        layer
    }

    #[test]
    fn no_style_is_noop() {
        let layer = test_layer(None);
        let mut rgba = vec![255u8, 0, 0, 255];
        rasterize_leaf_with_styles(
            &layer,
            &mut rgba,
            LeafStyleContext {
                width: 1,
                height: 1,
                light: GlobalLight::default(),
            },
        );
        assert_eq!(rgba, vec![255, 0, 0, 255]);
    }

    #[test]
    fn expand_from_shadow() {
        let style = LayerStyle::with_drop_shadow(DropShadowParams {
            common: EffectCommon {
                enabled: true,
                ..Default::default()
            },
            distance: 8.0,
            size: 2.0,
            ..Default::default()
        });
        let layer = test_layer(Some(style));
        assert!(leaf_dirty_expand_px(&layer) >= 8);
    }
}