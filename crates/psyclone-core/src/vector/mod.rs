//! Vector / path engine — **P3-11+**.

#![allow(missing_docs)]

pub mod path;

pub use path::{
    Anchor, Path, PathBooleanOp, PathData, Subpath, flatten_cubic, hit_test_path, path_boolean,
};