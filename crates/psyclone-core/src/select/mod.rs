//! Selection as a mask — component **C35** (`03` §4).
//!
//! Spec: [`06-Tools-Specification.md` §3], [`04-Document-Model.md` §7].

#![allow(missing_docs)]

pub mod advanced;
pub mod contour;
pub mod mask;
pub mod matting;
pub mod quickmask;
pub mod tools;

pub use advanced::{
    border_selection, colour_range_mask, colour_range_mask_samples,
    colour_range_mask_samples_localized, colour_range_preset_mask, contract_selection,
    contract_selection_ex, expand_selection, expand_selection_ex, feather_selection,
    grow_colour_contiguous,
    grow_selection, magnetic_lasso_snap, quick_select_expand, signed_edt_a8,
    signed_edt_a8_ex, similar_selection, soft_selection_edge, smooth_selection,
    ColourRangePreset,
};
pub use contour::{contour_segments_u8, no_pixels_above_half};
pub use matting::{TrimapLabel, alpha_from_trimap, decontaminate_rgba, grow_unknown};
pub use mask::{combine_coverage, CombineMode, Selection, SelectionState};
pub use quickmask::{AlphaChannel, ColorIndicates, QuickMask};
pub use tools::{
    apply_combine, feather_weight, marquee_coverage, point_in_poly, MarqueeKind, SelectToolOp,
};