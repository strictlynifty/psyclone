//! Job scheduling and concurrency — component **C37** (`03` §4).
//!
//! Spec: [`03-Architecture-Overview.md` §10]: priority tiers (§10.1), cancellation
//! (§10.3), backpressure and the "never block the canvas" rule (§10.4).
//!
//! One Phase 0-relevant obligation is recorded here so it is not lost: `03` §6.5's
//! **grow-at-a-safepoint** rule belongs to this module. "The core never grows memory
//! while a lease is outstanding. Allocation requests that would grow are queued, the
//! allocator returns `WouldGrow`, the scheduler drains open leases, and the grow
//! happens at the top of the next job." The TypeScript half of that guard ships in
//! Phase 0 (`packages/core-bindings/src/tiles/`); this half lands with the scheduler.
//!
//! **Phase 0: nothing.**
