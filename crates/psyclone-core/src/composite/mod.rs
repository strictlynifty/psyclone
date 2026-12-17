//! The compositor — component **C33** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §1–§8, §11]. `05` §2 is the **normative
//! blend table**.
//!
//! * **Spine C8 / A2** — gamma-encoded blend for 8/16-bit; linear for 32-bit.
//! * **Oracle independence** — production code never depends on `psyclone-testkit`.
//!   P1-14's CPU path is verified against `tests/fixtures/blend-vectors.json`.
//!
//! Modules: `cpu` (P1-14), `graph` (P1-15), `clip` (P1-16), `alpha` (P1-17),
//! `dirty` / `cache` (P1-18).

#![allow(missing_docs)]

pub mod alpha;
pub mod blendif;
pub mod cache;
pub mod clip;
pub mod cpu;
pub mod dirty;
pub mod flags;
pub mod flatten;
pub mod graph;
pub mod knockout;
pub mod leaf;
pub mod proxy;

/// Effect expansion for dirty rects (P3-02) — lives in style::expand, re-exported here.
pub use crate::style::expand::{EffectExpand, layer_style_expand, write_expand_px};
pub use alpha::{AlphaChain, AlphaInputs, alpha_chain, apply_density, blend_if_factor};
pub use blendif::{evaluate_blend_if, range_factor};
pub use cache::{CacheEntry, CacheKey, CacheKind, CompositeCache, is_backdrop_independent_mode};
pub use clip::{ClblMode, ClippedRunPlan, expand_clbl_off, plan_clipped_run, run_page_blend_mode};
pub use cpu::{
    AlphaCase, CompositeOut, EPS, EPS_TABLE, Rgb, TOL_ABS_NON_SEPARABLE, TOL_ABS_SEPARABLE,
    TOL_ABS_SOFT_LIGHT, blend_channel, blend_rgb, clamp01, composite_rgba8, composite_straight,
    mode_from_key,
};
pub use dirty::{
    DirtySet, clamp_rect_to_canvas, expand_rect, expand_rect_effect, intersect_rect, snap_to_tiles,
    union_rect,
};
pub use flags::{
    BlendingFlags, ShapeSource, isolate_interior_effects, resolve_mask_hides_effects, shape_source,
};
pub use flatten::{
    FlattenLayer, composite_layer_over_rgba8, composite_layer_over_rgba8_ex, flatten_layers_rgba8,
};
pub use graph::{Element, ExtraMask, build_elements, effective_fill, effective_opacity, leaf_ids};
pub use knockout::{KnockoutBackdrop, apply_knockout_shape, knockout_backdrop};
pub use leaf::{
    LeafStyleContext, apply_style_to_leaf_rgba8, leaf_dirty_expand_px, rasterize_leaf_with_styles,
};
pub use proxy::{
    DEFAULT_PROXY_VIEW_THRESHOLD, ProxyMode, ProxyViewState, evaluate_proxy_view,
    full_resolution_action_label, proxy_view_badge_text, suggest_proxy_mode,
};
