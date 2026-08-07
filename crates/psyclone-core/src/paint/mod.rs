//! Brush / paint engine — **P2-19+**, `06` §2.
//!
//! Dab emission, spacing residual, tip, dynamics land here.

#![allow(missing_docs)]

pub mod engine;
pub mod tip;

pub use engine::{PaintAt, SpacingInformation, StrokeEngine};
pub use tip::{BrushTip, falloff};