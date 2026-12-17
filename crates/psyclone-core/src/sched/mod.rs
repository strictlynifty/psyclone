//! Job scheduling and concurrency — component **C37** (`03` §4).
//!
//! Spec: [`03-Architecture-Overview.md` §10]: priority tiers, cancellation (P2-38),
//! backpressure and the "never block the canvas" rule.

#![allow(missing_docs)]

pub mod cancel;

pub use cancel::{CancelToken, Cancelled, Progress};
