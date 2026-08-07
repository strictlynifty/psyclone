//! Brush / paint engine — **P2-19+**, `06` §2.

#![allow(missing_docs)]

pub mod dynamics;
pub mod engine;
pub mod gradient;
pub mod smooth;
pub mod tip;

pub use dynamics::{FlowAccumulator, ShapeDynamicsSample, size_jitter};
pub use engine::{PaintAt, SpacingInformation, StrokeEngine};
pub use gradient::{bayer4, dither_u8, sample_gradient_tool};
pub use smooth::StrokeSmoother;
pub use tip::{BrushTip, falloff};