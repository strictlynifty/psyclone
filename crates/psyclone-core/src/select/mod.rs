//! Selection as an 8-bit mask paint device — **P1-27**, `06` §3.1, `04` §7.
//!
//! Model only (no tools). In-progress marquees live in session state (ADR-034);
//! this module is the **committed** `Document.selection`.

#![allow(missing_docs)]

pub mod mask;

pub use mask::{SelectionState, Selection};