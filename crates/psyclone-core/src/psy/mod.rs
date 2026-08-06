//! The `.psy` native container — part of component **C39** (`03` §4).
//!
//! Spec: [`07-File-Formats.md` §8–§11] and [`04-Document-Model.md` §9].
//!
//! **Spine A1 rule 1 lands here:** each `TileStore`'s `tile_size` is written into the
//! `.psy` manifest (`04` §9.3) and read back on open. That is what makes the default a
//! migration-safe tuning knob rather than an irreversible commitment — and it is why
//! CLAUDE.md §9 calls a literal `128` in a `.psy` reader a bug.
//!
//! **Phase 0: nothing.** CLAUDE.md §8 puts wire formats in escalate-not-decide
//! territory.
