//! The compositor — component **C33** (`03` §4).
//!
//! Spec: [`05-Compositing-and-Rendering.md` §1–§8]. `05` §2 is the **normative blend
//! table**; `05` §8 owns the render graph, dirty rects and mip selection.
//!
//! Two constraints that must not be softened when this lands:
//!
//! * **Spine C8 / A2** — blending happens in the document's working space,
//!   gamma-encoded, for 8- and 16-bit documents; 32-bit float documents blend linearly.
//! * **Spine A6 / ADR-026** — the render-target format is depth-dependent: 8-bit doc →
//!   `RGBA16F`, 16-bit and 32-bit → `RGBA32F`. A flat "RGBA16F everywhere" is a defect.
//!
//! **Phase 0: nothing.** `09` §4 Phase 0 scope-out: "Any GPU work beyond a capability
//! probe."
//!
//! **The oracle already exists, and it was written first.** P0-22 landed on 2026-08-06:
//! `psyclone_testkit::blend` is a scalar transcription of `05` §2, `05` §14.6's vectors
//! are at `tests/fixtures/blend-vectors.json`, and `psyclone_testkit::conformance` is
//! `10` §4's agreement-matrix runner. It lives outside `psyclone-core` deliberately, so
//! it cannot be contaminated by this module (`09` §5.1, `10` §5.2) — and `psyclone-core`
//! must never become a dependency of it.
//!
//! The consequence for whoever writes this module: when the CPU compositor disagrees
//! with the oracle, **the compositor is wrong until `05` §2 says otherwise.** Do not
//! edit the reference, loosen a `05` §11.3 `TOL_ABS`, or regenerate a vector to make a
//! kernel pass. When this module can composite, it implements
//! `psyclone_testkit::conformance::BlendOracle` as `RustCpuOracle` and joins the matrix
//! alongside the WGSL and GLSL kernels (`10` §4.1).
