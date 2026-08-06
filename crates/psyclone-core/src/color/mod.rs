//! Colour management — component **C38** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §7], [`04-Document-Model.md` §6], and
//! **ADR-020** (Little CMS). Working-space policy and the gamma-vs-linear rule of
//! Spine C8 / A2 live here.
//!
//! **Phase 0: nothing.** Note for later: `05` §7.2 forbids an `*-srgb` texture format
//! for document pixels — letting the driver linearize silently is the failure C8 exists
//! to prevent.
