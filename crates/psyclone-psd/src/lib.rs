//! `psyclone-psd` — PSD/PSB I/O in Rust.
//!
//! Spec: [`07-File-Formats.md` §2–§7], **ADR-008** ("`ag-psd` (TypeScript) for PSD I/O
//! in Phases 1–3 — Accepted, revisit Phase 4"), **ADR-014** (CMYK read deferred to
//! Phase 4 and scoped as an ag-psd patch/fork).
//!
//! **Phase 0 scope: a crate stub, and nothing more.** `09` §4 Phase 0's scope-out list
//! names "Any PSD code beyond a crate stub" explicitly. Phases 1–3 read and write PSD
//! through `@psyclone/psd-ts` (the `ag-psd` wrapper); this crate exists now only so
//! that the workspace shape, the CI matrix and `cargo tree` do not change when it is
//! filled in.
//!
//! Two research findings that must survive to Phase 4, recorded here because this is
//! where someone will look (Spine A4): `R2` §5.3 verified **against the library source**
//! that `ag-psd` *does* support PSB (the reader's `large` flag), 16-bit (since v20.0.0)
//! and 32-bit (since v20.1.0) — `R6` §4.3 says otherwise and is superseded. `ag-psd`'s
//! own README is stale on four separate points.

#![forbid(unsafe_code)]
#![warn(missing_docs)]

/// The format tag this crate will claim in `CodecHub`'s registry (`03` §4 C39).
pub const FORMAT_TAG: &str = "psd";

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    #[test]
    fn crate_compiles_and_is_wired_into_the_workspace() {
        // 09 §5 day 1's exit condition is `cargo check --workspace` passing with the
        // empty crates present. This test makes "present" mean something.
        assert_eq!(super::FORMAT_TAG, "psd");
    }
}
