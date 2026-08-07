//! Filters and adjustments — component **C34** (`03` §4).
//!
//! Phase 2: framework + MVP kernels + adjustment params.

#![allow(missing_docs)]

pub mod framework;
pub mod kernels;
pub mod stack;

pub use framework::{FilterInstance, PreviewRequest, apply_filter_rgba8};
pub use kernels::KernelId;
pub use stack::{FilterId, SmartFilter, SmartFilterMask, SmartFilterStack};