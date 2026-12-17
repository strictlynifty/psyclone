//! EngineData — **P4-11 / P4-12**, `07` section 5.
//!
//! Bespoke token syntax for text descriptors. Write marks layers stale;
//! we never regenerate `Rendered` bitmaps.

#![allow(missing_docs)]

pub mod read;
pub mod write;

pub use read::{EngineDataValue, collect_font_names, parse_engine_data};
pub use write::{
    WriteEngineDataOptions, invalidate_engine_data, invalidate_text_layer_flag, write_engine_data,
};
