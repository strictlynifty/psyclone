//! **The test that catches an uninstrumented binding function** — `09` §4 **P0-19**.
//!
//! Spec: [`08-Performance-and-Tech-Decisions.md` §B.4.5]: "Every generated binding
//! function is wrapped, at build time, in a counter increment for its boundary class."
//!
//! Two halves, and both are needed:
//!
//! 1. **The real manifest is clean.** `build.rs` scanned
//!    `crates/psyclone-wasm/src/lib.rs` on this build; every export it found routes
//!    through a counting wrapper. Adding an export without one fails
//!    `every_binding_function_is_instrumented` and the failure message names it.
//! 2. **The detector detects.** A clean manifest proves nothing if the scanner cannot
//!    see a violation, so the same scanner is run over synthetic sources containing
//!    exactly the mistakes a person makes: no wrapper, the wrong site string, a wrapper
//!    named only in a comment.
//!
//! `10` §10.1 explains why this is worth a dedicated test rather than a review habit:
//! the counter gate is "the highest-signal gate in the set" because algorithmic
//! regressions — an extra pass, a lost batch, a per-layer call inside a loop — are
//! invisible to timing noise and compound.

// CLAUDE.md §6 / ADR-021 deny these in non-test code; this is test code, and a test that
// cannot assert is not a test. Same scoping as `tests/prop_frac.rs`.
#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use psyclone_protocol::boundary::{self, MANIFEST, SCANNED_OK, SOURCE};
use psyclone_protocol::boundary_scan::{ScannedFn, scan_wasm_exports};
use psyclone_protocol::perf::BoundaryClass;

#[test]
fn the_manifest_was_generated_from_the_real_boundary() {
    // Read through a binding: `SCANNED_OK` is a generated `const`, and asserting on it
    // directly is a constant assertion clippy (rightly) flags — but the constant is
    // generated per build, so the assertion is not vacuous.
    let scanned_ok: bool = SCANNED_OK;
    assert!(
        scanned_ok,
        "crates/psyclone-protocol/build.rs could not read {SOURCE}, so the \
         boundary-crossing manifest is empty and nothing below means anything."
    );
    assert!(
        MANIFEST.len() >= 10,
        "the scan found only {} exports in {SOURCE}; the Phase 0 boundary has more than \
         that, so the scanner has stopped seeing them.",
        MANIFEST.len()
    );
    // Spot-check the exports 09 §4 Phase 0's exit criteria name, so a scanner that
    // silently matches nothing cannot pass by returning a list of unrelated items.
    for expected in [
        "psy_query",
        "psy_submit",
        "psy_version_banner",
        "memory_epoch",
    ] {
        assert!(
            boundary::find(expected).is_some(),
            "`{expected}` is exported from psyclone-wasm but is not in the manifest"
        );
    }
}

/// **This is the gate.** A new `#[wasm_bindgen]` export that forgets its counter fails
/// here, by name, on the build that adds it.
#[test]
fn every_binding_function_is_instrumented() {
    let bad = boundary::uninstrumented();
    assert!(
        bad.is_empty(),
        "08 §B.4.5 — {} binding function(s) cross the boundary without counting it:\n{}\n\
         Fix: wrap the body in `guarded(\"<fn name>\", …)` (fallible) or \
         `counted(\"<fn name>\", …)` (infallible) in crates/psyclone-wasm/src/lib.rs.",
        bad.len(),
        bad.iter()
            .map(|f| format!("  - {}", f.name))
            .collect::<Vec<_>>()
            .join("\n"),
    );
}

#[test]
fn every_export_is_classified_and_countable_except_the_lifecycle_hook() {
    for f in MANIFEST {
        assert_eq!(
            f.class,
            BoundaryClass::JsWasm,
            "{} is a wasm export, so it crosses the JS↔WASM boundary",
            f.name
        );
    }
    let lifecycle: Vec<_> = MANIFEST.iter().filter(|f| f.lifecycle).collect();
    assert_eq!(
        lifecycle.len(),
        1,
        "expected exactly one #[wasm_bindgen(start)] hook, found {lifecycle:?}"
    );
    assert_eq!(
        boundary::countable().count(),
        MANIFEST.len() - 1,
        "every export except the lifecycle hook is a countable crossing"
    );
}

// ---------------------------------------------------------------------------
// The detector detects — the half that makes the half above meaningful.
// ---------------------------------------------------------------------------

/// The shape of a well-instrumented export, used as the control in every case below.
const GOOD: &str = r#"
#[wasm_bindgen]
#[must_use]
pub fn psy_good(payload: &str) -> String {
    guarded("psy_good", || Ok(payload.len()))
}
"#;

fn only(src: &str) -> ScannedFn {
    let mut found = scan_wasm_exports(src);
    assert_eq!(found.len(), 1, "expected one export, got {found:?}");
    found.remove(0)
}

#[test]
fn the_control_case_passes() {
    let f = only(GOOD);
    assert_eq!(f.name, "psy_good");
    assert!(f.is_instrumented());
    assert_eq!(f.diagnosis(), None);
}

/// The mistake this whole mechanism exists for: a new export, no counter.
#[test]
fn an_export_with_no_counter_is_caught_and_named() {
    let f = only(
        r#"
#[wasm_bindgen]
#[must_use]
pub fn psy_forgotten(payload: &str) -> String {
    // Straight through to the core, no counting.
    psyclone_core::version_banner()
}
"#,
    );
    assert_eq!(f.name, "psy_forgotten");
    assert!(!f.is_instrumented());
    let why = f
        .diagnosis()
        .expect("an uninstrumented export must explain itself");
    assert!(why.contains("psy_forgotten"), "{why}");
    assert!(why.contains("08 §B.4.5"), "{why}");
}

/// Copy-paste: the wrapper is there, the site string is the function it was copied from.
/// `08` §B.4.5 wants the budget assertion to name the *offending* call site, so a wrong
/// name is worse than none — it sends the reader to an innocent function.
#[test]
fn a_copy_pasted_site_string_is_caught() {
    let f = only(
        r#"
#[wasm_bindgen]
#[must_use]
pub fn psy_new_thing(payload: &str) -> String {
    guarded("psy_old_thing", || Ok(payload.len()))
}
"#,
    );
    assert!(!f.is_instrumented());
    let why = f.diagnosis().unwrap_or_default();
    assert!(why.contains("psy_old_thing"), "{why}");
    assert!(why.contains("the site string"), "{why}");
}

#[test]
fn a_wrapper_named_only_in_a_comment_does_not_count() {
    let f = only(
        r#"
#[wasm_bindgen]
pub fn psy_liar() -> u32 {
    // This one is guarded("psy_liar") — honestly, it is.
    7
}
"#,
    );
    assert!(!f.is_instrumented(), "a comment is not an increment");
}

#[test]
fn a_wrapper_named_only_in_a_string_does_not_count() {
    let f = only(
        r##"
#[wasm_bindgen]
pub fn psy_stringy() -> String {
    String::from(r#"counted("psy_stringy", || 1)"#)
}
"##,
    );
    assert!(!f.is_instrumented(), "a string literal is not an increment");
}

/// An `extern` block holds *imports* — the host functions wasm calls out to. They are
/// not exports and counting them would double-count every panic report.
#[test]
fn extern_imports_are_not_treated_as_exports() {
    let found = scan_wasm_exports(
        r#"
#[wasm_bindgen]
unsafe extern "C" {
    #[wasm_bindgen(js_namespace = __psyclone, js_name = onCorePanic)]
    fn report_panic(message: &str);
}
"#,
    );
    assert!(
        found.is_empty(),
        "imports must not appear as exports: {found:?}"
    );
}

/// `#[wasm_bindgen(start)]` runs once during instantiation. It is not a crossing anybody
/// can budget per frame, so it is exempt — and the exemption is narrow: `start` only.
#[test]
fn the_start_hook_is_exempt_but_nothing_else_is() {
    let start = only(
        r#"
#[wasm_bindgen(start)]
pub fn start() {
    std::panic::set_hook(Box::new(|_| {}));
}
"#,
    );
    assert!(start.is_lifecycle());
    assert!(start.is_instrumented(), "the start hook is exempt");

    let not_start = only(
        r#"
#[wasm_bindgen(js_name = doThing)]
pub fn psy_do_thing() {
    let _ = 1;
}
"#,
    );
    assert!(
        !not_start.is_lifecycle(),
        "only `start` is a lifecycle hook"
    );
    assert!(!not_start.is_instrumented());
}

#[test]
fn a_wasm_bindgen_struct_is_not_a_crossing() {
    let found = scan_wasm_exports(
        r#"
#[wasm_bindgen]
pub struct ScratchInfo {
    ptr: u32,
}
"#,
    );
    assert!(found.is_empty(), "a type is not a call: {found:?}");
}

/// Braces inside strings and comments must not move the body's end, or the scanner would
/// read the *next* function's wrapper and call the current one instrumented.
#[test]
fn braces_in_strings_and_comments_do_not_shift_the_body() {
    let found = scan_wasm_exports(
        r##"
#[wasm_bindgen]
pub fn psy_first() -> String {
    // } this brace is a lie {
    let s = "}{ and so is this }{";
    let raw = r#"}}}}"#;
    format!("{s}{raw}")
}

#[wasm_bindgen]
pub fn psy_second() -> String {
    counted("psy_second", || String::new())
}
"##,
    );
    assert_eq!(found.len(), 2, "{found:?}");
    assert!(!found[0].is_instrumented(), "psy_first has no counter");
    assert!(found[1].is_instrumented(), "psy_second has one");
}

/// A nested call must not satisfy the check for the outer function: the increment has to
/// be *this* function's, not one it happens to mention.
#[test]
fn a_method_call_that_ends_in_the_wrapper_name_does_not_count() {
    let f = only(
        r#"
#[wasm_bindgen]
pub fn psy_sneaky() -> u32 {
    self.guarded("psy_sneaky", || 1);
    already_counted("psy_sneaky", || 2)
}
"#,
    );
    assert!(
        !f.is_instrumented(),
        "`self.guarded(` and `already_counted(` are different functions"
    );
}

/// The manifest and a fresh scan of the same file must agree. If they do not, the build
/// script is reading a stale copy — the failure mode that would let an uninstrumented
/// export ship while this test file stayed green.
#[test]
fn the_manifest_matches_a_fresh_scan_of_the_source() {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../psyclone-wasm/src/lib.rs");
    let Ok(src) = std::fs::read_to_string(path) else {
        panic!("could not read {path}");
    };
    let fresh = scan_wasm_exports(&src);
    let fresh_names: Vec<&str> = fresh.iter().map(|f| f.name.as_str()).collect();
    let manifest_names: Vec<&str> = MANIFEST.iter().map(|f| f.name).collect();
    assert_eq!(
        manifest_names, fresh_names,
        "the generated manifest is stale; `cargo:rerun-if-changed` is not firing"
    );
    for (a, b) in MANIFEST.iter().zip(fresh.iter()) {
        assert_eq!(a.instrumented, b.is_instrumented(), "{}", a.name);
    }
}
