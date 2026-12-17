//! Document tree, layer arena, blend params, invariants â€” **P1-07 / P1-08**.
//!
//! Spec: [`04-Document-Model.md` Â§3â€“Â§4, Â§10], ADR-029/030/031.
//!
//! * **Identity** is [`LayerId`] (ULID). [`LayerHandle`] is a runtime accelerator only.
//! * **Order** is [`LayerPosition`] `(parent, frac)` â€” one atomic property.
//! * **Pixels** are referenced only via [`crate::tiles::TileStoreId`] (ADR-031).
//! * **Validation** reports [`validate::Violation`]s; it never panics on bad input.
//!
//! Field-level docs will densify as the schema stabilises; the module docs are the
//! contract for Phase 1.
#![allow(missing_docs)]

mod adjustment;
mod apply;
mod arena;
mod artboard;
mod blend;
mod comps;
mod feed;
mod fill;
mod frac;
mod gray;
mod linked;
mod meta;
mod new;
mod ops;
mod pattern;
mod rasterize;
pub mod resample;
mod smartobject;
mod snap;
mod tree;
mod validate;
mod view;

pub use adjustment::{AdjustmentKind, AdjustmentParams, apply_adjustment_rgb};
pub use apply::{apply, apply_patch, lower, patches_preserve_ids};
pub use arena::{Layer, LayerArena, LayerBody, first_frac};
pub use artboard::{
    Artboard, ArtboardBackground, Artboards, artboard_nest_allowed, auto_nest_layer,
    auto_nest_target, canvas_union_with_artboards, clear_artboards, delete_artboard, members_of,
    new_artboard, preset_bounds, rename_artboard, reparent_members_into_groups, seed_artboards,
    set_artboard_background, set_artboard_bounds, set_layer_membership, set_prevent_auto_nest,
};
pub use blend::{BlendIf, BlendIfRange, BlendMode, BlendParams, Knockout};
pub use comps::{
    LayerComp, LayerCompState, LayerComps, apply_layer_comp, delete_layer_comp, new_layer_comp,
    resize_document_canvas, update_layer_comp, write_pairing_complete,
};
pub use feed::FeedBuilder;
pub use fill::{FillContent, GradientFill, GradientStop, GradientStyle, SolidColor, sample_fill};
pub use frac::{allocate_frac, check_unique_fracs, needs_rebalance, rebalance_parent};
pub use gray::{ga_to_rgba, rgba_to_gray_rgba};
pub use linked::{
    LinkedBadge, LinkedSmartObjectStatus, badge_for_state, mark_linked_missing,
    mark_linked_modified, place_linked, relink, resolve_linked, status_from_source,
};
pub use meta::{MetaBag, Namespace};
pub use new::{NewDocumentSpec, new_document, new_document_minted};
pub use pattern::{PatternDef, PatternId, PatternStore, sample_pattern_rgba};
pub use rasterize::{
    RasterizePlan, RasterizeTarget, clear_style_after_bake, flatten_style_warning, plan_rasterize,
    plan_rasterize_shape, rasterize_smart_object_to_pixel, smart_object_rasterize_warning,
};
pub use smartobject::{
    BlobRef, LinkedState, QuadTransform, SmartObject, SmartObjectSource, SmartObjectStore,
};
pub mod layer_ops {
    pub use super::ops::*;
}
pub use resample::{ResampleMode, resize_rgba8, rotate90_cw_rgba8};
pub use snap::{SnapContext, SnapResult, SnapTarget, snap_point};
pub use tree::{ColorMode, ColorSpace, Document, DocumentMeta, LayerTree};
pub use validate::{Severity, Violation, validate_document};
pub use view::{ViewState, mip_level_from_zoom};

// Re-export protocol ids used at the document surface.
pub use psyclone_protocol::{DocumentId, LayerHandle, LayerId, LayerPosition};
