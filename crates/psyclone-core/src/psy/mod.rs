//! The `.psy` native container and codecs — component **C39** (`03` §4).
//!
//! Spec: [`07-File-Formats.md` §8–§11] and [`04-Document-Model.md` §9].
//!
//! **Spine A1 rule 1 lands here:** each `TileStore`'s `tile_size` is written into the
//! `.psy` manifest (`04` §9.3) and read back on open.
//!
//! Phase 1 ships PNG codec + format sniff (`codec`). Full `.psy` archive is Phase 2.

#![allow(missing_docs)]

pub mod codec;
pub mod preflight;

pub use codec::{CodecFormat, CodecHub, DecodedImage, decode_auto, sniff};
pub use preflight::{PreflightReport, project_working_set, refuse_if_over_budget};