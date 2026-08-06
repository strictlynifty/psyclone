//! Adjustment and filter kernels — component **C34** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md`] for the kernels' colour behaviour and
//! [`01-Feature-Inventory-and-Prioritization.md`] for which filter ships in which
//! phase.
//!
//! Notes for whoever lands this: ADR-015 sanctions a flat, bounded, short-lived
//! `FixedBuffer` for filter working buffers (Spine A3) — canvas-sized flat buffers are
//! not. CLAUDE.md §6: no `unsafe` in filter kernels; use bounds-checked slices and let
//! LLVM hoist the checks.
//!
//! **Phase 0: nothing.**
