//! Rasterize commands — **P3-31**, `01` section 2.3.
//!
//! Converts type/shape/fill/smart-object (and vector mask) into pixel layers.
//! Photopea-style warnings are returned as strings for the host dialog.

#![allow(missing_docs)]

use super::arena::{Layer, LayerBody};
use super::smartobject::SmartObject;
use crate::tiles::TileStoreId;
use crate::vector::shape::ShapeLayer;

/// What to rasterize.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RasterizeTarget {
    Layer,
    Type,
    Shape,
    Fill,
    VectorMask,
    SmartObject,
    All,
}

/// Result of a rasterize intent check / apply plan.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RasterizePlan {
    pub target: RasterizeTarget,
    pub warnings: Vec<String>,
    pub can_proceed: bool,
}

/// Inspect a layer and produce warnings (does not mutate).
#[must_use]
pub fn plan_rasterize(layer: &Layer, target: RasterizeTarget) -> RasterizePlan {
    let mut warnings = Vec::new();
    let mut can_proceed = true;
    match (&layer.body, target) {
        (LayerBody::Pixel { .. }, RasterizeTarget::Layer | RasterizeTarget::All) => {
            warnings.push("Layer is already raster.".into());
            can_proceed = false;
        }
        (LayerBody::Group { .. }, _) => {
            warnings.push("Cannot rasterize a group; rasterize members or merge first.".into());
            can_proceed = false;
        }
        (
            LayerBody::SmartObject { .. },
            RasterizeTarget::SmartObject | RasterizeTarget::Layer | RasterizeTarget::All,
        ) => {
            warnings.push(
                "Rasterizing a smart object discards transform editability and smart filters."
                    .into(),
            );
        }
        (LayerBody::Pixel { .. }, RasterizeTarget::SmartObject) => {
            warnings.push("Not a smart object.".into());
            can_proceed = false;
        }
        _ => {
            // Shape/type/fill bodies not yet on LayerBody — warn generically.
            if matches!(
                target,
                RasterizeTarget::Type | RasterizeTarget::Shape | RasterizeTarget::Fill
            ) {
                warnings.push(format!(
                    "Rasterize {target:?}: non-pixel content will become a pixel layer; live params are discarded."
                ));
            }
        }
    }
    if layer.effects.as_ref().is_some_and(|e| e.enabled) {
        warnings.push(
            "Layer styles remain as effects after rasterize of content; use Flatten Style to bake."
                .into(),
        );
    }
    RasterizePlan {
        target,
        warnings,
        can_proceed,
    }
}

/// Convert smart object layer body to pixel body (caller supplies empty tile store).
///
/// Does not sample the embedded blob — host must fill tiles after this structural change.
pub fn rasterize_smart_object_to_pixel(
    layer: &mut Layer,
    tiles: TileStoreId,
) -> Result<Vec<String>, String> {
    let plan = plan_rasterize(layer, RasterizeTarget::SmartObject);
    if !plan.can_proceed {
        return Err(plan.warnings.join("; "));
    }
    match &layer.body {
        LayerBody::SmartObject { .. } => {
            layer.body = LayerBody::Pixel {
                tiles,
                is_background: false,
            };
            Ok(plan.warnings)
        }
        _ => Err("Not a smart object".into()),
    }
}

/// Flatten layer styles into a note for the host (actual bake uses style::apply on tiles).
#[must_use]
pub fn flatten_style_warning(layer: &Layer) -> Option<String> {
    if layer.effects.as_ref().is_some_and(|e| e.enabled) {
        Some(
            "Flattening layer style bakes effects into pixels; style parameters will be cleared."
                .into(),
        )
    } else {
        None
    }
}

/// Clear style after bake.
pub fn clear_style_after_bake(layer: &mut Layer) {
    layer.effects = None;
}

/// Shape layer helper: describe rasterize of a shape payload (not yet on LayerBody).
#[must_use]
pub fn plan_rasterize_shape(shape: &ShapeLayer) -> RasterizePlan {
    let mut warnings =
        vec!["Shape becomes a pixel layer; live shape properties are discarded.".into()];
    if shape.stroke.as_ref().is_some_and(|s| s.enabled) {
        warnings.push("Shape stroke will be rasterized with the fill.".into());
    }
    RasterizePlan {
        target: RasterizeTarget::Shape,
        warnings,
        can_proceed: true,
    }
}

/// Smart object rasterize warning from payload alone.
#[must_use]
pub fn smart_object_rasterize_warning(so: &SmartObject) -> String {
    format!(
        "Rasterizing smart object '{}' ({}×{}) discards non-destructive transform.",
        so.identifier, so.source_width, so.source_height
    )
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use super::{flatten_style_warning, plan_rasterize_shape, smart_object_rasterize_warning};
    use crate::document::{Layer, first_frac};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{LayerId, LayerPosition, Ulid};

    #[test]
    fn pixel_layer_already_raster() {
        let layer = Layer::pixel(
            LayerId(Ulid::from_parts(1, 1).unwrap()),
            LayerPosition::new(None, first_frac().unwrap()),
            "P",
            TileStoreId(0),
        );
        let p = plan_rasterize(&layer, RasterizeTarget::Layer);
        assert!(!p.can_proceed);
    }

    #[test]
    fn smart_object_warns() {
        use crate::document::smartobject::{BlobRef, QuadTransform, SmartObject};
        let so = SmartObject::embedded(
            "id",
            BlobRef {
                hash: "h".into(),
                byte_len: 1,
            },
            "a.psd",
            "8BPB",
            10,
            10,
            QuadTransform::from_rect(0.0, 0.0, 10.0, 10.0),
        );
        let mut layer = Layer::pixel(
            LayerId(Ulid::from_parts(1, 2).unwrap()),
            LayerPosition::new(None, first_frac().unwrap()),
            "SO",
            TileStoreId(0),
        );
        layer.body = LayerBody::SmartObject {
            smart: Box::new(so),
        };
        let p = plan_rasterize(&layer, RasterizeTarget::SmartObject);
        assert!(p.can_proceed);
        assert!(!p.warnings.is_empty());
        let w = rasterize_smart_object_to_pixel(&mut layer, TileStoreId(9)).unwrap();
        assert!(matches!(layer.body, LayerBody::Pixel { tiles, .. } if tiles.0 == 9));
        assert!(!w.is_empty());
    }

    #[test]
    fn helpers_emit_warnings() {
        let layer = Layer::pixel(
            LayerId(Ulid::from_parts(1, 3).unwrap()),
            LayerPosition::new(None, first_frac().unwrap()),
            "P",
            TileStoreId(0),
        );
        assert!(flatten_style_warning(&layer).is_none());
        use crate::document::smartobject::{BlobRef, QuadTransform, SmartObject};
        let so = SmartObject::embedded(
            "x",
            BlobRef {
                hash: "h".into(),
                byte_len: 1,
            },
            "f",
            "t",
            1,
            1,
            QuadTransform::from_rect(0.0, 0.0, 1.0, 1.0),
        );
        assert!(smart_object_rasterize_warning(&so).contains("Rasterizing"));
        use crate::document::{FillContent, SolidColor};
        use crate::vector::shape::ShapeLayer;
        let shape = ShapeLayer::rectangle(
            0.0,
            0.0,
            1.0,
            1.0,
            FillContent::Solid(SolidColor::default()),
        );
        assert!(plan_rasterize_shape(&shape).can_proceed);
    }
}
