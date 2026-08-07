//! The compositor — component **C33** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §1–§8, §11]. `05` §2 is the **normative
//! blend table**.
//!
//! * **Spine C8 / A2** — gamma-encoded blend for 8/16-bit; linear for 32-bit.
//! * **Oracle independence** — production code never depends on `psyclone-testkit`.
//!   P1-14's CPU path is verified against `tests/fixtures/blend-vectors.json`.

#![allow(missing_docs)]

pub mod cpu;

pub use cpu::{
    AlphaCase, CompositeOut, EPS, EPS_TABLE, Rgb, TOL_ABS_NON_SEPARABLE, TOL_ABS_SEPARABLE,
    TOL_ABS_SOFT_LIGHT, blend_channel, blend_rgb, clamp01, composite_rgba8, composite_straight,
    mode_from_key,
};
