//! Layer styles / effects engine — **P3-01**, `05` section 12.2, `04` section 3.8.
//!
//! Per-layer effect stack; honours Fill vs Opacity; applies to groups later.
//! Effect *evaluation* deepens in P3-02…P3-08; this module owns the model.

#![allow(missing_docs)]

pub mod apply;
pub mod bevel;
pub mod engine;
pub mod expand;
pub mod fidelity;
pub mod glow;
pub mod ops;
pub mod overlay;
pub mod shadow;
pub mod stroke;

pub use apply::{
    apply_layer_style_rgba8, apply_layer_style_rgba8_with_pattern, StylePatternBind,
};
pub use bevel::{BevelDirection, BevelEmbossParams, BevelStyle, BevelTechnique, apply_bevel_smooth_alpha};
pub use engine::{
    EffectCommon, EffectKind, EffectStack, LayerStyle, effect_expand_px, fill_scales_effects,
    render_order,
};
pub use fidelity::{
    disc_rgba, max_abs_delta, render_style_case_rgba, run_style_case, run_style_fidelity_suite,
    style_fidelity_cases, style_suite_fingerprint, write_style_candidates, StyleFidelityCase,
};
pub use expand::{EffectExpand, layer_style_expand, write_expand_px};
pub use glow::{GlowParams, GlowSource, GlowTechnique, InnerGlowParams, OuterGlowParams};
pub use ops::{
    GlobalLight, apply_global_light, clear_style, copy_style, paste_style, resolve_angle,
};
pub use overlay::{
    ColorOverlayParams, GradientOverlayParams, PatternOverlayParams, SatinParams,
};
pub use shadow::{
    DropShadowParams, InnerShadowParams, apply_drop_shadow_alpha, apply_inner_shadow_alpha,
    shadow_offset,
};
pub use stroke::{StrokeFill, StrokePosition, StrokeParams, stroke_write_expand};