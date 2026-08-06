//! `psyclone-testkit` — fixtures, the golden-image harness, the corpus loader.
//!
//! Spec: [`10-Testing-Strategy.md` §5] (golden-image testing), `09` §4 P0-21.
//!
//! This crate is **test infrastructure**. It is not shipped, it may panic, and it is
//! allowed to be slow. What it may not be is *convenient in the wrong direction*: the
//! single most important thing in here is that [`golden::assert_golden`] cannot create
//! a golden, and that blessing one is a separate, deliberate, evidence-carrying step
//! (`10` §5.2's anti-circularity rule).
//!
//! # The oracle (P0-22)
//!
//! [`blend`] is the **scalar reference implementation of `05` §2** — the oracle every
//! later compositor result is checked against. [`vectors`] loads `05` §14.6's test
//! vectors, and [`conformance`] is `10` §4's agreement-matrix runner over both.
//!
//! It lives here, and not in `psyclone-core`, on purpose. `09` §5.1: writing the
//! reference *before* the compositor *"means the oracle cannot be contaminated by the
//! implementation."* `10` §5.2 makes the same argument structurally for
//! `tools/gen-golden`, and `tools/arch-check` enforces it. Building the compositor
//! first and then writing the reference to match it converts a correctness suite into a
//! tautology (CLAUDE.md §9).

#![warn(missing_docs)]

pub mod blend;
pub mod conformance;
pub mod golden;
pub mod vectors;
