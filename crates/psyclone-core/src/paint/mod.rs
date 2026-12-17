//! Brush / paint engine — **P2-19+**, `06` §2.

#![allow(missing_docs)]

pub mod dabcache;
pub mod dynamics;
pub mod engine;
pub mod gradient;
pub mod heal;
pub mod session;
pub mod smooth;
pub mod stamp;
pub mod tip;

pub use dabcache::{DabCache, DabMask, DabPrecision};
pub use dynamics::{FlowAccumulator, ShapeDynamicsSample, size_jitter};
pub use engine::{PaintAt, SpacingInformation, StrokeEngine};
pub use gradient::{bayer4, dither_u8, sample_gradient_tool};
pub use heal::{heal_dab_rgba8, patch_normal_rgba8, red_eye_rgba8, spot_heal_rgba8};
pub use session::PaintWorkspace;
pub use smooth::StrokeSmoother;
pub use stamp::{PaintColor, flatten_store_roi, stamp_dab, stamp_dabs};
pub use tip::{BrushTip, falloff};
