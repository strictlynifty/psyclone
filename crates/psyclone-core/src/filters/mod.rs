//! Filters and adjustments — component **C34** (`03` §4).
//!
//! Phase 2: framework + MVP kernels + adjustment params.

#![allow(missing_docs)]

pub mod adjust;
pub mod blur_gallery;
pub mod cube;
pub mod framework;
pub mod gallery;
pub mod kernels;
pub mod liquify;
pub mod stack;

pub use adjust::{RgbLut, build_lut, pack_lut_texture};

pub use blur_gallery::{
    box_blur_rgba8, field_blur_rgba8, iris_blur_rgba8, spin_blur_rgba8, tilt_shift_rgba8,
};
pub use framework::{
    FilterInstance, PreviewRequest, apply_filter_rgba8, apply_named_effect_rgba8,
};
pub use gallery::{GalleryFilter, GallerySet, apply_gallery_rgba8};
pub use cube::{CubeLut, apply_cube_rgba8, parse_cube};
pub use kernels::KernelId;
pub use liquify::{LiquifyMode, WarpMesh, sample_warped_rgba8};
pub use stack::{FilterId, SmartFilter, SmartFilterMask, SmartFilterStack};