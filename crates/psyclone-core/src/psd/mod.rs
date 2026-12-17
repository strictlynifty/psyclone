//! PSD preserve / opaque blocks / EngineData — Phase 4.

#![allow(missing_docs)]

pub mod composite_out;
pub mod engine_data;
pub mod invalidate;
pub mod preserve;

pub use composite_out::{CompositeOutDecision, MergedDataPolicy, decide_composite_out};
pub use engine_data::{
    EngineDataValue, WriteEngineDataOptions, collect_font_names, invalidate_engine_data,
    invalidate_text_layer_flag, parse_engine_data, write_engine_data,
};
pub use invalidate::{
    EditKind, InvalidationRule, InvalidationTarget, invalidation_table, preflight_messages,
};
pub use preserve::{OpaqueAttachment, OpaqueBlock, PreserveBag};
