//! PSD preserve / opaque blocks — **P4-01+**.

#![allow(missing_docs)]

pub mod invalidate;
pub mod preserve;

pub use invalidate::{EditKind, InvalidationRule, InvalidationTarget, invalidation_table, preflight_messages};
pub use preserve::{OpaqueAttachment, OpaqueBlock, PreserveBag};