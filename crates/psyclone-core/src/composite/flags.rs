//! Blending-option flags — **P4-16**, `05` section 6.4.
//!
//! `clbl` partly in P1-16; this module models `infx`, `tsly`, `lmgm`, `vmgm`
//! and the mask-link back-compat rule.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use serde::{Deserialize, Serialize};

/// PSD blending-option flags carried on a layer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BlendingFlags {
    /// `clbl` — blend clipped layers as group.
    pub blend_clipped: bool,
    /// `infx` — blend interior effects as group.
    pub blend_interior: bool,
    /// `tsly` — transparency shapes layer (when false, alpha feeds opacity not shape).
    pub transparency_shapes_layer: bool,
    /// `lmgm` — layer mask hides effects (true = mask crossfades final result).
    pub layer_mask_hides_effects: bool,
    /// `vmgm` — vector mask hides effects.
    pub vector_mask_hides_effects: bool,
}

impl Default for BlendingFlags {
    fn default() -> Self {
        Self {
            blend_clipped: true,
            blend_interior: true,
            transparency_shapes_layer: true,
            layer_mask_hides_effects: false,
            vector_mask_hides_effects: false,
        }
    }
}

/// Back-compat when `lmgm`/`vmgm` key is absent: unlinked mask ⇒ hides effects.
#[must_use]
pub fn resolve_mask_hides_effects(
    key_present: bool,
    key_value: bool,
    mask_linked: bool,
) -> bool {
    if key_present {
        key_value
    } else {
        // Unlinked ⇒ 1 (hides effects); linked ⇒ 0
        !mask_linked
    }
}

/// Where shape is taken from when applying `tsly`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShapeSource {
    /// Pixel alpha contributes to shape `f`.
    PixelAlpha,
    /// Pixel alpha contributes to opacity `q` only (effects use full bounds).
    OpacityOnly,
}

#[must_use]
pub fn shape_source(tsly: bool) -> ShapeSource {
    if tsly {
        ShapeSource::PixelAlpha
    } else {
        ShapeSource::OpacityOnly
    }
}

/// Whether interior effects are isolated before the layer blend mode (`infx`).
#[must_use]
pub fn isolate_interior_effects(infx: bool) -> bool {
    infx
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn defaults_match_psd() {
        let f = BlendingFlags::default();
        assert!(f.transparency_shapes_layer);
        assert!(!f.layer_mask_hides_effects);
    }

    #[test]
    fn back_compat_unlinked() {
        assert!(resolve_mask_hides_effects(false, false, false));
        assert!(!resolve_mask_hides_effects(false, false, true));
        assert!(resolve_mask_hides_effects(true, true, true));
    }

    #[test]
    fn tsly_routing() {
        assert_eq!(shape_source(true), ShapeSource::PixelAlpha);
        assert_eq!(shape_source(false), ShapeSource::OpacityOnly);
    }

    #[test]
    fn all_flag_combinations_serde() {
        for clbl in [false, true] {
            for infx in [false, true] {
                for tsly in [false, true] {
                    for lmgm in [false, true] {
                        for vmgm in [false, true] {
                            let f = BlendingFlags {
                                blend_clipped: clbl,
                                blend_interior: infx,
                                transparency_shapes_layer: tsly,
                                layer_mask_hides_effects: lmgm,
                                vector_mask_hides_effects: vmgm,
                            };
                            let j = serde_json::to_string(&f).unwrap();
                            let back: BlendingFlags = serde_json::from_str(&j).unwrap();
                            assert_eq!(back, f);
                            assert_eq!(isolate_interior_effects(f.blend_interior), infx);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn mask_link_backcompat_matrix() {
        // key present wins
        assert!(!resolve_mask_hides_effects(true, false, false));
        assert!(resolve_mask_hides_effects(true, true, true));
        // key absent: unlinked ⇒ hides; linked ⇒ not
        assert!(resolve_mask_hides_effects(false, true, false));
        assert!(!resolve_mask_hides_effects(false, true, true));
    }
}