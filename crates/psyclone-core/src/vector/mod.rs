//! Vector / path engine — **P3-11+**.

#![allow(missing_docs)]

pub mod convert;
pub mod path;
pub mod shape;

pub use convert::{
    path_to_selection, polyline_to_path, selection_to_path, simplify_polyline, CoverageBuffer,
};
pub use path::{
    Anchor, Path, PathBooleanOp, PathData, Subpath, flatten_cubic, flatten_path, hit_test_path,
    path_boolean,
};
pub use shape::{
    FillRule, LiveShape, ShapeLayer, ShapeStroke, StrokeAlign, StrokeCap, StrokeJoin,
};