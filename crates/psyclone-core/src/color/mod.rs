//! Colour management — component **C38** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §7], [`04-Document-Model.md` §6], and
//! **ADR-020** (Little CMS). Working-space policy and Spine C8 / A2 live here.

#![allow(missing_docs)]

pub mod icc;

pub use icc::{ColorManagement, IccProfile};