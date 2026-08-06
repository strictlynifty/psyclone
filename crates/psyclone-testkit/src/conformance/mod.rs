//! The numerical-conformance runner — `10` §4.
//!
//! Spec: [`10-Testing-Strategy.md` §4] in full, which calls itself *"the most important
//! section here"* and whose §4.2 gives this module's path and its API shape.
//!
//! # The four-oracle principle (`10` §4.1)
//!
//! `05` §14 ships an independently-generated vector set. *"The naive use is to assert
//! the Rust CPU compositor against the table. **That tests one of four
//! implementations.**"*
//!
//! | Oracle | Implementation | Status today |
//! |---|---|---|
//! | `Table` | The JSON itself | **[`TableOracle`] — exists** |
//! | `ScalarRef` | [`crate::blend`], `05` §2 transcribed | **[`ScalarRefOracle`] — exists (P0-22)** |
//! | `RustCpu` | `psyclone_core::compositor::cpu`, `05` §11 | Phase 1, with the compositor |
//! | `Wgsl` | The WGSL composite kernel, `05` §10.2 | Phase 1, headless WebGPU |
//! | `Glsl` | The `naga`-generated GLSL ES 3.00 kernel, `05` §10.3 | Phase 1, headless WebGL2 |
//!
//! `10` §4.1's five-oracle-shaped point stands with two: **the runner asserts the full
//! agreement matrix, not N independent comparisons against the table**, because
//! per-implementation tolerances admit `Wgsl = +0.9·TOL` and `Glsl = −0.9·TOL` — both
//! "passing" while differing from each other by `1.8·TOL`, a visible seam the moment a
//! driver blocklist moves a user between backends.
//!
//! [`run_matrix`] therefore takes a slice of oracles and compares every unordered pair.
//! With two oracles that is one comparison per site; adding the third costs nothing but
//! a `Box::new`.
//!
//! # Why `ScalarRef` is not called `RustCpu`
//!
//! `10` §4.1 names `RustCpu` as *"`psyclone_core::compositor::cpu` — the declared
//! reference path"*. That is the **production** CPU compositor and it does not exist
//! yet. This crate's oracle is P0-22's scalar reference: written from `05` §2 *before*
//! the compositor, deliberately, so that — `09` §5.1 — *"the oracle cannot be
//! contaminated by the implementation."* They are two different oracles and the matrix
//! is stronger for holding both. When the compositor lands it implements
//! [`BlendOracle`] as `RustCpuOracle` and joins the matrix; nothing here changes.

use std::fmt::Write as _;
use std::path::Path;

use crate::blend::{
    AlphaCase, BlendMode, CompositeOut, Rgb, blend_channel, blend_rgb, composite_straight,
    dissolve, lowbias32,
};
use crate::vectors::BlendVectors;

/// `10` §4.3 regime **R-A** — specification conformance.
///
/// > `abs(a−b) ≤ 5×10⁻⁷` (the JSON carries six decimals). **Effectively bit-exact** —
/// > both sides are f32 evaluations of one closed form on identical inputs.
///
/// Any comparison with the `Table` oracle uses this; oracle-vs-oracle comparisons use
/// `05` §11.3's `TOL_ABS` instead (regime R-B).
pub const EPS_TABLE: f32 = 5e-7;

/// How close two oracles must agree at one site.
///
/// `10` §4.3 defines three regimes and this type carries the two that are numeric.
/// R-C — whole-composite ΔE2000 fidelity — belongs to [`crate::golden`], not here.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Tolerance {
    /// Absolute difference bound.
    Abs(f32),
}

impl Tolerance {
    /// Whether `a` and `b` are within bound.
    #[must_use]
    pub fn holds(self, a: f32, b: f32) -> bool {
        match self {
            Self::Abs(t) => (a - b).abs() <= t,
        }
    }

    /// The bound, as a number.
    #[must_use]
    pub const fn bound(self) -> f32 {
        match self {
            Self::Abs(t) => t,
        }
    }
}

/// The tolerance for a given `(mode, oracle-pair)`.
///
/// `10` §4.3: *"One definition site. A tolerance defined twice will diverge."* This is
/// that site for the conformance runner; the classification itself lives once more in
/// [`BlendMode::op_class`], transcribed from `05` §11.3's table.
///
/// > `10` §4.3 names `psyclone_core::precision::TOL_ABS` as the single definition site
/// > *"imported by both the compositor's debug assertions and the runner"*. That module
/// > does not exist yet, and this crate deliberately does not depend on `psyclone-core`
/// > (see the module docs). When `psyclone_core::precision` lands, [`OpClass::tol_abs`]
/// > must become a re-export of it rather than a second copy. Registered as
/// > **OQ-10-17**.
#[must_use]
pub fn tolerance(mode: BlendMode, a: &dyn BlendOracle, b: &dyn BlendOracle) -> Tolerance {
    match (a.name(), b.name()) {
        // R-A — one side is the specification itself.
        (TableOracle::NAME, _) | (_, TableOracle::NAME) => Tolerance::Abs(EPS_TABLE),
        // R-B — cross-implementation, 05 §11.3's TOL_ABS by op class.
        _ => Tolerance::Abs(mode.op_class().tol_abs()),
    }
}

/// One implementation of the `05` §2 specification, addressable uniformly.
///
/// `10` §4.2's trait, with two additions: [`Self::lowbias32`], because `05` §14.6's
/// `dissolve.lowbias32` block exercises the finalizer alone and `10` §4.4 requires it
/// verified *"before any pixel is composited"*; and [`Self::covers`], so an oracle that
/// genuinely cannot answer for a mode says so instead of returning a plausible number.
pub trait BlendOracle: Send + Sync {
    /// The oracle's name, as it appears in a failure message and in the matrix
    /// artefact.
    fn name(&self) -> &'static str;

    /// True when this oracle materialises through an f16 target, which selects the
    /// `TOL_ABS` row (`05` §11.3 rule 1).
    ///
    /// Both oracles that exist today are pure f32, so both report `false`. A GPU oracle
    /// rendering into an RGBA16F target reports `true`, and `05` §11.3 rule 1 then
    /// requires the CPU side to mirror the f16 rounding at the same point.
    fn quantizes_f16(&self) -> bool;

    /// Whether this oracle has an answer for `mode`. Default: every mode with a `B`.
    fn covers(&self, mode: BlendMode) -> bool {
        mode.has_blend_function()
    }

    /// `B(Cb, Cs)` for a separable mode, one value per pair.
    fn separable(&self, mode: BlendMode, pairs: &[(f32, f32)]) -> Vec<f32>;

    /// `B(Cb, Cs)` for any mode, one triple per `(Cb, Cs)` pair.
    fn non_separable(&self, mode: BlendMode, triples: &[(Rgb, Rgb)]) -> Vec<Rgb>;

    /// The full `05` §1.3 compositing equation, one result per case.
    fn alpha_composite(&self, cases: &[AlphaCase]) -> Vec<CompositeOut>;

    /// `05` §14.6 `dissolve.threshold` — `lowbias32(mix(x, y, seed))`.
    fn dissolve_hash(&self, inputs: &[(i32, i32, u32)]) -> Vec<u32>;

    /// `05` §14.6 `dissolve.lowbias32` — the finalizer alone, on raw `u32` input.
    fn lowbias32(&self, inputs: &[u32]) -> Vec<u32>;
}

/// The oracle P0-22 delivers: [`crate::blend`], `05` §2 transcribed.
#[derive(Debug, Clone, Copy, Default)]
pub struct ScalarRefOracle;

impl ScalarRefOracle {
    /// The name that appears in failure messages.
    pub const NAME: &'static str = "ScalarRef";
}

impl BlendOracle for ScalarRefOracle {
    fn name(&self) -> &'static str {
        Self::NAME
    }

    fn quantizes_f16(&self) -> bool {
        // Pure f32 scalar arithmetic. 05 §11.3 rule 1's f16 mirroring exists to match a
        // GPU render target; there is no render target here.
        false
    }

    fn separable(&self, mode: BlendMode, pairs: &[(f32, f32)]) -> Vec<f32> {
        pairs
            .iter()
            .map(|&(cb, cs)| blend_channel(mode, cb, cs))
            .collect()
    }

    fn non_separable(&self, mode: BlendMode, triples: &[(Rgb, Rgb)]) -> Vec<Rgb> {
        triples
            .iter()
            .map(|&(cb, cs)| blend_rgb(mode, cb, cs))
            .collect()
    }

    fn alpha_composite(&self, cases: &[AlphaCase]) -> Vec<CompositeOut> {
        cases.iter().map(composite_straight).collect()
    }

    fn dissolve_hash(&self, inputs: &[(i32, i32, u32)]) -> Vec<u32> {
        inputs
            .iter()
            .map(|&(x, y, seed)| lowbias32(dissolve::dissolve_mix(x, y, seed)))
            .collect()
    }

    fn lowbias32(&self, inputs: &[u32]) -> Vec<u32> {
        inputs.iter().copied().map(lowbias32).collect()
    }
}

/// `05` §14.6's JSON, read back as an oracle. The specification itself.
#[derive(Debug, Clone)]
pub struct TableOracle {
    vectors: BlendVectors,
}

impl TableOracle {
    /// The name that appears in failure messages, and the discriminator
    /// [`tolerance`] switches on to select `10` §4.3's regime R-A.
    pub const NAME: &'static str = "Table";

    /// Wrap a loaded vector set.
    #[must_use]
    pub const fn new(vectors: BlendVectors) -> Self {
        Self { vectors }
    }

    /// The vectors this oracle answers from.
    #[must_use]
    pub const fn vectors(&self) -> &BlendVectors {
        &self.vectors
    }

    fn pair_index(&self, pair: (f32, f32)) -> Option<usize> {
        self.vectors.separable.pairs.iter().position(|&p| p == pair)
    }

    fn triple_index(&self, triple: (Rgb, Rgb)) -> Option<usize> {
        self.vectors
            .non_separable
            .triples
            .iter()
            .position(|&t| t == triple)
    }
}

impl BlendOracle for TableOracle {
    fn name(&self) -> &'static str {
        Self::NAME
    }

    fn quantizes_f16(&self) -> bool {
        false
    }

    fn covers(&self, mode: BlendMode) -> bool {
        self.vectors.separable.rows.iter().any(|r| r.mode == mode)
            || self
                .vectors
                .non_separable
                .rows
                .iter()
                .any(|r| r.mode == mode)
    }

    /// # Panics
    ///
    /// When asked for a mode or a pair the fixture does not carry. The table is data:
    /// it cannot extrapolate, and returning an interpolated value would make the
    /// specification oracle guess. Callers use [`BlendOracle::covers`] and the
    /// fixture's own `pairs` slice.
    fn separable(&self, mode: BlendMode, pairs: &[(f32, f32)]) -> Vec<f32> {
        let row = self
            .vectors
            .separable
            .rows
            .iter()
            .find(|r| r.mode == mode)
            .unwrap_or_else(|| {
                panic!(
                    "05 §14.6's separable block carries no row for {:?} ({}). \
                     The table cannot extrapolate; check `covers()` first.",
                    mode,
                    mode.key()
                )
            });
        pairs
            .iter()
            .map(|&p| {
                let i = self.pair_index(p).unwrap_or_else(|| {
                    panic!(
                        "05 §14.6's `separable._pairs` does not contain {p:?}. \
                         The fixture carries {} pairs and 05 §14.1/§14.2 print 16 — \
                         see BlendVectors::load's \"Known gaps\".",
                        self.vectors.separable.pairs.len()
                    )
                });
                row.values[i]
            })
            .collect()
    }

    /// # Panics
    ///
    /// As [`Self::separable`], for the `nonSeparable` block.
    fn non_separable(&self, mode: BlendMode, triples: &[(Rgb, Rgb)]) -> Vec<Rgb> {
        let row = self
            .vectors
            .non_separable
            .rows
            .iter()
            .find(|r| r.mode == mode)
            .unwrap_or_else(|| {
                panic!(
                    "05 §14.6's nonSeparable block carries no row for {:?} ({})",
                    mode,
                    mode.key()
                )
            });
        triples
            .iter()
            .map(|&t| {
                let i = self
                    .triple_index(t)
                    .unwrap_or_else(|| panic!("05 §14.6's `_triples` does not contain {t:?}"));
                row.values[i]
            })
            .collect()
    }

    /// # Panics
    ///
    /// When a case is not one the fixture carries, matched on every input field.
    fn alpha_composite(&self, cases: &[AlphaCase]) -> Vec<CompositeOut> {
        cases
            .iter()
            .map(|c| {
                let v = self
                    .vectors
                    .alpha_composite
                    .iter()
                    .find(|v| v.case == *c)
                    .unwrap_or_else(|| {
                        panic!("05 §14.6's alphaComposite block carries no row for {c:?}")
                    });
                CompositeOut {
                    color: Rgb::splat(v.expected_co),
                    alpha: v.expected_ao,
                    premultiplied: Rgb::splat(v.expected_co_premul),
                }
            })
            .collect()
    }

    /// # Panics
    ///
    /// When an input is not one of the fixture's threshold rows.
    fn dissolve_hash(&self, inputs: &[(i32, i32, u32)]) -> Vec<u32> {
        inputs
            .iter()
            .map(|&(x, y, seed)| {
                self.vectors
                    .dissolve
                    .threshold
                    .iter()
                    .find(|r| (r.x, r.y, r.seed) == (x, y, seed))
                    .unwrap_or_else(|| {
                        panic!("05 §14.6's dissolve.threshold has no row for ({x},{y},{seed})")
                    })
                    .h
            })
            .collect()
    }

    /// # Panics
    ///
    /// When an input is not one of the fixture's `lowbias32` pairs.
    fn lowbias32(&self, inputs: &[u32]) -> Vec<u32> {
        inputs
            .iter()
            .map(|&n| {
                self.vectors
                    .dissolve
                    .lowbias32
                    .iter()
                    .find(|(k, _)| *k == n)
                    .unwrap_or_else(|| panic!("05 §14.6's dissolve.lowbias32 has no pair for {n}"))
                    .1
            })
            .collect()
    }
}

/// Where a comparison happened. `10` §4.2's `Site`.
#[derive(Debug, Clone)]
pub struct Site {
    /// The mode under test.
    pub mode: BlendMode,
    /// The input, rendered for a human: `"B(0.25, 0.75)"`, `"Co @ αb=0.5 αs=0.5"`, …
    pub locus: String,
    /// First oracle's name.
    pub a: &'static str,
    /// Second oracle's name.
    pub b: &'static str,
}

/// One disagreement.
#[derive(Debug, Clone)]
pub struct Failure {
    /// Where.
    pub site: Site,
    /// What oracle `a` said.
    pub value_a: f32,
    /// What oracle `b` said.
    pub value_b: f32,
    /// The bound that was exceeded.
    pub tolerance: f32,
}

/// What one matrix run measured.
///
/// `10` §4.5 point 4: *"The blast radius is bounded and reported. The same run's matrix
/// shows `RustCpu ↔ Wgsl` disagreeing at 47 of 2 100 sites, all Soft Light. That one
/// fact says the CPU path is fine and the shader is wrong."* Keeping the site count and
/// the per-mode grouping is what makes that sentence possible.
#[derive(Debug, Clone, Default)]
pub struct Report {
    /// Names of the oracles that participated, in order.
    pub oracles: Vec<&'static str>,
    /// Total scalar comparisons performed.
    pub comparisons: usize,
    /// Every disagreement.
    pub failures: Vec<Failure>,
    /// Modes with a `B()` that no oracle in the run could answer for — `10` §4.2's
    /// *"their ABSENCE IS REPORTED, never silent"*, applied to coverage as well as to
    /// oracles.
    pub uncovered_modes: Vec<&'static str>,
}

impl Report {
    /// Record one comparison.
    pub fn assert_close(&mut self, site: Site, a: f32, b: f32, tol: Tolerance) {
        self.comparisons += 1;
        if !tol.holds(a, b) {
            self.failures.push(Failure {
                site,
                value_a: a,
                value_b: b,
                tolerance: tol.bound(),
            });
        }
    }

    /// Record one bit-exact comparison of integers (`10` §4.3: the dissolve hash).
    pub fn assert_eq_u32(&mut self, site: Site, a: u32, b: u32) {
        self.comparisons += 1;
        if a != b {
            self.failures.push(Failure {
                site,
                value_a: a as f32,
                value_b: b as f32,
                tolerance: 0.0,
            });
        }
    }

    /// Whether every comparison held.
    #[must_use]
    pub fn is_green(&self) -> bool {
        self.failures.is_empty()
    }

    /// A human-readable failure list, grouped by mode so the blast radius is visible.
    #[must_use]
    pub fn render_failures(&self) -> String {
        if self.failures.is_empty() {
            return format!(
                "{} comparisons across {} oracles [{}] — all within tolerance",
                self.comparisons,
                self.oracles.len(),
                self.oracles.join(", ")
            );
        }
        let mut s = format!(
            "{} of {} conformance comparisons failed across [{}]:\n",
            self.failures.len(),
            self.comparisons,
            self.oracles.join(", ")
        );
        let mut modes: Vec<&'static str> =
            self.failures.iter().map(|f| f.site.mode.key()).collect();
        modes.sort_unstable();
        modes.dedup();
        for key in modes {
            let n = self
                .failures
                .iter()
                .filter(|f| f.site.mode.key() == key)
                .count();
            let _ = writeln!(s, "  {key}: {n} site(s)");
            for f in self
                .failures
                .iter()
                .filter(|f| f.site.mode.key() == key)
                .take(8)
            {
                let _ = writeln!(
                    s,
                    "    {} — {} = {}, {} = {} (|Δ| = {:.3e} > {:.3e})",
                    f.site.locus,
                    f.site.a,
                    f.value_a,
                    f.site.b,
                    f.value_b,
                    (f.value_a - f.value_b).abs(),
                    f.tolerance
                );
            }
        }
        s
    }

    /// Write the matrix artefact `10` §4.2 attaches to a CI run.
    ///
    /// # Errors
    ///
    /// Any I/O failure. `10` §12.3 rule 6 restricts writes to `target/` or a
    /// `tempfile` directory, so callers pass a path under `target/`.
    pub fn write_artifact(&self, path: &Path) -> Result<(), String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
        }
        let mut s = String::from("{\n");
        let _ = writeln!(
            s,
            "  \"oracles\": [{}],",
            self.oracles
                .iter()
                .map(|o| format!("{o:?}"))
                .collect::<Vec<_>>()
                .join(", ")
        );
        let _ = writeln!(s, "  \"comparisons\": {},", self.comparisons);
        let _ = writeln!(s, "  \"failureCount\": {},", self.failures.len());
        let _ = writeln!(
            s,
            "  \"uncoveredModes\": [{}],",
            self.uncovered_modes
                .iter()
                .map(|m| format!("{m:?}"))
                .collect::<Vec<_>>()
                .join(", ")
        );
        s.push_str("  \"failures\": [\n");
        for (i, f) in self.failures.iter().enumerate() {
            let _ = writeln!(
                s,
                "    {{ \"mode\": {:?}, \"locus\": {:?}, \"a\": {:?}, \"b\": {:?}, \
                 \"valueA\": {:.9}, \"valueB\": {:.9}, \"tolerance\": {:.9} }}{}",
                f.site.mode.key(),
                f.site.locus,
                f.site.a,
                f.site.b,
                f.value_a,
                f.value_b,
                f.tolerance,
                if i + 1 == self.failures.len() {
                    ""
                } else {
                    ","
                }
            );
        }
        s.push_str("  ]\n}\n");
        std::fs::write(path, s).map_err(|e| format!("{}: {e}", path.display()))
    }
}

/// Run the **full agreement matrix** over every unordered pair of oracles.
///
/// `10` §4.1: *"The runner asserts the full agreement matrix, not four independent
/// comparisons against the table… The cross-implementation bound is the one that maps
/// to a user-visible defect."*
///
/// Coverage is driven by the fixture, not by [`BlendMode::ALL_28`]: a mode the vectors
/// do not carry cannot be compared against the `Table` oracle, and asserting two
/// non-table oracles against each other on a mode with no expectation would test
/// agreement without testing correctness. Modes with a `B()` that the fixture omits are
/// reported in [`Report::uncovered_modes`] rather than silently skipped.
#[must_use]
pub fn run_matrix(oracles: &[Box<dyn BlendOracle>], v: &BlendVectors) -> Report {
    let mut report = Report {
        oracles: oracles.iter().map(|o| o.name()).collect(),
        ..Report::default()
    };

    // --- 05 §14.1 / §14.2 — separable modes -------------------------------------
    for row in &v.separable.rows {
        let results: Vec<Vec<f32>> = oracles
            .iter()
            .map(|o| o.separable(row.mode, &v.separable.pairs))
            .collect();
        for (i, j) in unordered_pairs(oracles.len()) {
            let tol = tolerance(row.mode, oracles[i].as_ref(), oracles[j].as_ref());
            for (k, (&x, &y)) in results[i].iter().zip(&results[j]).enumerate() {
                let (cb, cs) = v.separable.pairs[k];
                report.assert_close(
                    Site {
                        mode: row.mode,
                        locus: format!("B({cb}, {cs})"),
                        a: oracles[i].name(),
                        b: oracles[j].name(),
                    },
                    x,
                    y,
                    tol,
                );
            }
        }
    }

    // --- 05 §14.4 — non-separable modes ------------------------------------------
    for row in &v.non_separable.rows {
        let results: Vec<Vec<Rgb>> = oracles
            .iter()
            .map(|o| o.non_separable(row.mode, &v.non_separable.triples))
            .collect();
        for (i, j) in unordered_pairs(oracles.len()) {
            let tol = tolerance(row.mode, oracles[i].as_ref(), oracles[j].as_ref());
            for (k, (x, y)) in results[i].iter().zip(&results[j]).enumerate() {
                let (cb, cs) = v.non_separable.triples[k];
                for (ch, (&xv, &yv)) in ["R", "G", "B"]
                    .iter()
                    .zip(x.to_array().iter().zip(y.to_array().iter()))
                {
                    report.assert_close(
                        Site {
                            mode: row.mode,
                            locus: format!(
                                "B(({},{},{}), ({},{},{})).{ch}",
                                cb.r, cb.g, cb.b, cs.r, cs.g, cs.b
                            ),
                            a: oracles[i].name(),
                            b: oracles[j].name(),
                        },
                        xv,
                        yv,
                        tol,
                    );
                }
            }
        }
    }

    // --- 05 §14.5 — the compositing equation with alpha ---------------------------
    let cases = v.alpha_cases();
    let composites: Vec<Vec<CompositeOut>> =
        oracles.iter().map(|o| o.alpha_composite(&cases)).collect();
    for (i, j) in unordered_pairs(oracles.len()) {
        for (k, case) in cases.iter().enumerate() {
            let tol = tolerance(case.mode, oracles[i].as_ref(), oracles[j].as_ref());
            let (x, y) = (composites[i][k], composites[j][k]);
            let locus = |what: &str| Site {
                mode: case.mode,
                locus: format!(
                    "{what} @ Cb={} Cs={} αb={} αs={}",
                    case.cb.r, case.cs.r, case.alpha_b, case.alpha_s
                ),
                a: oracles[i].name(),
                b: oracles[j].name(),
            };
            report.assert_close(locus("Co"), x.color.r, y.color.r, tol);
            report.assert_close(locus("αo"), x.alpha, y.alpha, tol);
            report.assert_close(locus("co"), x.premultiplied.r, y.premultiplied.r, tol);
        }
    }

    // --- 05 §14.6 dissolve — bit-exact, before any pixel is composited ------------
    let hash_inputs = v.dissolve_inputs();
    let hashes: Vec<Vec<u32>> = oracles
        .iter()
        .map(|o| o.dissolve_hash(&hash_inputs))
        .collect();
    let finalizer_inputs: Vec<u32> = v.dissolve.lowbias32.iter().map(|(k, _)| *k).collect();
    let finalized: Vec<Vec<u32>> = oracles
        .iter()
        .map(|o| o.lowbias32(&finalizer_inputs))
        .collect();
    for (i, j) in unordered_pairs(oracles.len()) {
        for (k, &(x, y, seed)) in hash_inputs.iter().enumerate() {
            report.assert_eq_u32(
                Site {
                    mode: BlendMode::Dissolve,
                    locus: format!("lowbias32(mix({x},{y},{seed}))"),
                    a: oracles[i].name(),
                    b: oracles[j].name(),
                },
                hashes[i][k],
                hashes[j][k],
            );
        }
        for (k, &n) in finalizer_inputs.iter().enumerate() {
            report.assert_eq_u32(
                Site {
                    mode: BlendMode::Dissolve,
                    locus: format!("lowbias32({n})"),
                    a: oracles[i].name(),
                    b: oracles[j].name(),
                },
                finalized[i][k],
                finalized[j][k],
            );
        }
    }

    // --- Coverage, reported rather than assumed -----------------------------------
    report.uncovered_modes = BlendMode::ALL_28
        .into_iter()
        .filter(|m| m.has_blend_function())
        .filter(|m| !oracles.iter().all(|o| o.covers(*m)))
        .map(BlendMode::key)
        .collect();

    report
}

/// Every unordered pair of indices below `n`.
fn unordered_pairs(n: usize) -> Vec<(usize, usize)> {
    let mut out = Vec::new();
    for i in 0..n {
        for j in (i + 1)..n {
            out.push((i, j));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::blend::OpClass;

    #[test]
    fn table_comparisons_use_regime_r_a_and_oracle_pairs_use_r_b() {
        let t = TableOracle::new(BlendVectors::load_default().expect("fixture"));
        let s = ScalarRefOracle;
        assert_eq!(
            tolerance(BlendMode::SoftLight, &t, &s),
            Tolerance::Abs(EPS_TABLE)
        );
        assert_eq!(
            tolerance(BlendMode::SoftLight, &s, &s),
            Tolerance::Abs(OpClass::Transcendental.tol_abs())
        );
        assert_eq!(
            tolerance(BlendMode::Multiply, &s, &s),
            Tolerance::Abs(OpClass::Arithmetic.tol_abs())
        );
        assert_eq!(
            tolerance(BlendMode::ColorDodge, &s, &s),
            Tolerance::Abs(OpClass::Division.tol_abs())
        );
    }

    #[test]
    fn unordered_pairs_are_what_a_full_matrix_needs() {
        assert_eq!(unordered_pairs(1), vec![]);
        assert_eq!(unordered_pairs(2), vec![(0, 1)]);
        assert_eq!(unordered_pairs(4).len(), 6);
    }

    #[test]
    fn a_disagreeing_oracle_is_reported_with_its_blast_radius() {
        /// An oracle that is wrong about Soft Light and right about everything else —
        /// `10` §4.5's worked example, in miniature.
        struct SqrtSoftLight;
        impl BlendOracle for SqrtSoftLight {
            fn name(&self) -> &'static str {
                "SqrtVariant"
            }
            fn quantizes_f16(&self) -> bool {
                false
            }
            fn separable(&self, mode: BlendMode, pairs: &[(f32, f32)]) -> Vec<f32> {
                if mode == BlendMode::SoftLight {
                    return pairs
                        .iter()
                        .map(|&(cb, cs)| {
                            if cs <= 0.5 {
                                2.0 * cb * cs + cb * cb * (1.0 - 2.0 * cs)
                            } else {
                                2.0 * cb * (1.0 - cs) + cb.sqrt() * (2.0 * cs - 1.0)
                            }
                        })
                        .collect();
                }
                ScalarRefOracle.separable(mode, pairs)
            }
            fn non_separable(&self, mode: BlendMode, triples: &[(Rgb, Rgb)]) -> Vec<Rgb> {
                ScalarRefOracle.non_separable(mode, triples)
            }
            fn alpha_composite(&self, cases: &[AlphaCase]) -> Vec<CompositeOut> {
                ScalarRefOracle.alpha_composite(cases)
            }
            fn dissolve_hash(&self, inputs: &[(i32, i32, u32)]) -> Vec<u32> {
                ScalarRefOracle.dissolve_hash(inputs)
            }
            fn lowbias32(&self, inputs: &[u32]) -> Vec<u32> {
                ScalarRefOracle.lowbias32(inputs)
            }
        }

        let v = BlendVectors::load_default().expect("fixture");
        let oracles: Vec<Box<dyn BlendOracle>> = vec![
            Box::new(TableOracle::new(v.clone())),
            Box::new(SqrtSoftLight),
        ];
        let report = run_matrix(&oracles, &v);
        assert!(!report.is_green(), "the sqrt variant must be caught");
        assert!(
            report
                .failures
                .iter()
                .all(|f| f.site.mode == BlendMode::SoftLight),
            "blast radius must be Soft Light alone: {}",
            report.render_failures()
        );
    }
}
