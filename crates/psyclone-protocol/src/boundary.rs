//! The generated boundary-crossing manifest — `09` §4 **P0-19**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.5], [`§B.3`] cost centre 3.
//!
//! [`MANIFEST`] is **generated** by this crate's `build.rs` from the actual text of
//! `crates/psyclone-wasm/src/lib.rs` on every build that touches it. It is not a list
//! anybody maintains, which is the entire point: §B.4.5's counter is worth having only
//! if a *new* binding function cannot escape it, and the way a counter normally rots is
//! that the person adding the twenty-first export does not know the first twenty were
//! wrapped by hand.
//!
//! What consumes it:
//!
//! | Consumer | Use |
//! |---|---|
//! | `tests/boundary_instrumentation.rs` | Fails if any export is not instrumented, naming it |
//! | `crates/psyclone-protocol/src/bin/export_ts.rs` | Emits the same table into `packages/shared-types` |
//! | `packages/core-bindings/src/protocol/count.ts` | Validates every site it is asked to count |
//!
//! The scanner itself is [`crate::boundary_scan`], compiled into both the build script
//! and the library so the check and the generation cannot diverge.

use crate::perf::BoundaryClass;

/// One instrumented (or, on a bad day, uninstrumented) binding function.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct BoundaryFn {
    /// The exported name — the JS-visible name and the counter's site string.
    pub name: &'static str,
    /// Which boundary it crosses. Every `#[wasm_bindgen]` export is
    /// [`BoundaryClass::JsWasm`]; the field exists because the manifest is the table
    /// the TypeScript side reads, and the worker and IPC classes are counted against
    /// the same budgets from the same table.
    pub class: BoundaryClass,
    /// The counting wrapper the body routes through, if any.
    pub wrapper: Option<&'static str>,
    /// `#[wasm_bindgen(start)]` — the module initialiser, which is not a countable
    /// crossing because it runs once during instantiation.
    pub lifecycle: bool,
    /// Whether the counter increment is present with the right site string.
    pub instrumented: bool,
}

include!(concat!(env!("OUT_DIR"), "/boundary_manifest.rs"));

/// Every export that is *not* instrumented — empty on a healthy build.
#[must_use]
pub fn uninstrumented() -> Vec<&'static BoundaryFn> {
    MANIFEST.iter().filter(|f| !f.instrumented).collect()
}

/// Look up an export by its site string.
#[must_use]
pub fn find(name: &str) -> Option<&'static BoundaryFn> {
    MANIFEST.iter().find(|f| f.name == name)
}

/// The exports that count a crossing — the manifest minus the lifecycle hooks.
pub fn countable() -> impl Iterator<Item = &'static BoundaryFn> {
    MANIFEST.iter().filter(|f| !f.lifecycle)
}
