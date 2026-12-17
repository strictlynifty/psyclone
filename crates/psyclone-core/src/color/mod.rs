//! Colour management — component **C38** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §7], [`04-Document-Model.md` §6], and
//! **ADR-020** (Little CMS). Working-space policy and Spine C8 / A2 live here.

#![allow(missing_docs)]

pub mod cmm;
pub mod icc;
pub mod indexed;
pub mod policy;
pub mod proof;

pub use cmm::{
    ConvertResult, RenderingIntent, apply_matrix_rgb, assign_profile, assign_untagged,
    cmm_backend_id, cmm_transform_available, convert_rgba8_matrix, convert_to_profile_identity,
    linear_to_srgb, srgb_to_linear,
};
pub use icc::{ColorManagement, IccProfile};
pub use indexed::{
    Palette, bayer4_threshold, bitmap_to_rgba8, indexed_to_rgba, quantize_floyd_steinberg,
    quantize_nearest, threshold_1bit,
};
pub use proof::{ProofSettings, gamut_warning_mask, soft_proof_note};
