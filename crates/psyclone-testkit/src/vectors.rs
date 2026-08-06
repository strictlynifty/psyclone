//! The `05` §14.6 blend test-vector fixture loader.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §14.6]. `09` §4 **P0-22**, whose deliverable
//! paths are `crates/psyclone-testkit/src/vectors.rs` and
//! `tests/fixtures/blend-vectors.json`.
//!
//! # Why the data is a file and not a `const`
//!
//! `10` §4.1's four-oracle principle needs **one** vector set read by four
//! implementations — `RustCpu`, `Wgsl`, `Glsl` and the `Table` itself. Three of those
//! do not exist yet and one of them will be reached from TypeScript. A JSON file at the
//! repository root is the only representation all four can share; a Rust `const` would
//! have to be transcribed a second time for the TS oracle, and a second transcription
//! of a numeric table is a second chance to get it wrong.
//!
//! # Where the file lives, and the three doc paths that disagree
//!
//! The canonical copy is **`tests/fixtures/blend-vectors.json`**, which is the path
//! `09` §4's P0-22 row names. Two sibling docs name different paths for the same file:
//! `05` §14.6 and `10` §4.1 say `crates/psyclone-core/tests/data/blend-vectors.json`,
//! and `10` §12.1's fixture table routes "Blend vectors JSON" to `crates/*/tests/data/`
//! while reserving `tests/fixtures/` for E2E and integration documents.
//!
//! P0-22's own row wins here because it is the acceptance criterion for this task, and
//! because a path under `crates/psyclone-core/` would put the oracle's input inside the
//! crate the oracle exists to judge. Registered as **OQ-10-16**; it is a doc-alignment
//! question, not a behaviour question, and it is reported rather than resolved
//! unilaterally (CLAUDE.md §8).
//!
//! # What this loader does not do
//!
//! It does not repair the fixture. `05` §14.6 describes its own JSON block as *"Schema
//! and a representative slice"*, and the slice is a strict subset of §14.1–§14.5's
//! printed tables — see [`BlendVectors::load`]'s "Known gaps" section. The loader
//! reports what is present and never synthesizes a missing cell, because a vector the
//! oracle invented is not a vector.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use serde::Deserialize;

use crate::blend::{AlphaCase, BlendMode, Rgb};

/// The repository-relative path of the canonical fixture (`09` §4 P0-22).
pub const FIXTURE_REL_PATH: &str = "tests/fixtures/blend-vectors.json";

/// The `$schema` value `05` §14.6 stamps into the file.
pub const SCHEMA_ID: &str = "psyclone/test-vectors/blend-v1";

/// `05` §2.5 / OQ-05-04 — which `Divide(0,0)` convention the suite expects.
///
/// `05` §14.1 is explicit: *"`Divide(0,0) = 0` is Psyclone's backdrop-first convention;
/// **R3's own table uses the `Cs`-only guard and gives 1.0 here** — see OQ-05-04, and
/// carry both expectations behind a flag."* This is that flag.
///
/// It is **[UNVERIFIED]** which one Photoshop implements. The default is Psyclone's,
/// and changing the default requires the single Photoshop measurement OQ-05-04 names —
/// not a code change.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum DivideZeroConvention {
    /// Psyclone's, and the fixture's: `Divide(0,0) = 0`. Mirrors the Color Dodge guard
    /// ordering and preserves "black stays black".
    #[default]
    BackdropGuardFirst,
    /// R3's verification table and Juckett's implementation: `Divide(0,0) = 1`.
    SourceGuardFirst,
}

impl DivideZeroConvention {
    /// The expected `Divide(0,0)` under this convention.
    #[must_use]
    pub const fn expected_divide_zero_zero(self) -> f32 {
        match self {
            Self::BackdropGuardFirst => 0.0,
            Self::SourceGuardFirst => 1.0,
        }
    }

    /// Read the flag from `PSY_DIVIDE_ZERO` (`backdrop-first` | `source-first`),
    /// defaulting to Psyclone's convention.
    ///
    /// An unrecognised value is deliberately **not** an error here; it is reported by
    /// [`Self::from_env_checked`] so a typo in CI cannot silently select the default.
    #[must_use]
    pub fn from_env() -> Self {
        Self::from_env_checked().unwrap_or_default()
    }

    /// [`Self::from_env`], but an unrecognised `PSY_DIVIDE_ZERO` is an error.
    ///
    /// # Errors
    ///
    /// When the variable is set to anything other than the two spellings.
    pub fn from_env_checked() -> Result<Self, String> {
        match std::env::var("PSY_DIVIDE_ZERO") {
            Err(_) => Ok(Self::default()),
            Ok(v) => match v.as_str() {
                "backdrop-first" => Ok(Self::BackdropGuardFirst),
                "source-first" => Ok(Self::SourceGuardFirst),
                other => Err(format!(
                    "PSY_DIVIDE_ZERO = {other:?} is not a convention. Expected \
                     \"backdrop-first\" (Psyclone / 05 §2.5, Divide(0,0)=0) or \
                     \"source-first\" (R3's table / Juckett, Divide(0,0)=1). See OQ-05-04."
                )),
            },
        }
    }
}

/// One row of `05` §14.1/§14.2's separable tables: a mode and its `B(Cb,Cs)` over
/// [`SeparableVectors::pairs`].
#[derive(Debug, Clone)]
pub struct SeparableRow {
    /// The mode, resolved from its PSD 4CC.
    pub mode: BlendMode,
    /// `B(Cb, Cs)` for each pair, index-aligned with [`SeparableVectors::pairs`].
    pub values: Vec<f32>,
}

/// `05` §14.6's `separable` block.
#[derive(Debug, Clone)]
pub struct SeparableVectors {
    /// The `(Cb, Cs)` pairs every row is evaluated at.
    pub pairs: Vec<(f32, f32)>,
    /// One row per separable blend function, ordered by `05` §2.1's permutation index.
    pub rows: Vec<SeparableRow>,
}

/// One row of `05` §14.4's non-separable table.
#[derive(Debug, Clone)]
pub struct NonSeparableRow {
    /// The mode, resolved from its PSD 4CC.
    pub mode: BlendMode,
    /// `B(Cb, Cs)` for each triple, index-aligned with
    /// [`NonSeparableVectors::triples`].
    pub values: Vec<Rgb>,
}

/// `05` §14.6's `nonSeparable` block.
#[derive(Debug, Clone)]
pub struct NonSeparableVectors {
    /// The `(Cb, Cs)` RGB triples every row is evaluated at.
    pub triples: Vec<(Rgb, Rgb)>,
    /// One row per non-separable mode, ordered by `05` §2.1's permutation index.
    pub rows: Vec<NonSeparableRow>,
}

/// One row of `05` §14.5's alpha-compositing table.
#[derive(Debug, Clone, Copy)]
pub struct AlphaCompositeVector {
    /// The compositing problem, ready for [`crate::blend::composite_straight`].
    pub case: AlphaCase,
    /// `Co` — the expected straight result colour (the table is greyscale, so one
    /// channel).
    pub expected_co: f32,
    /// `αo` — the expected output alpha.
    pub expected_ao: f32,
    /// `co = Co · αo` — the expected premultiplied result colour.
    pub expected_co_premul: f32,
}

/// One row of `05` §14.3's Soft Light variant-discrimination table.
///
/// `10` §4.5 works this table end to end: the assert that actually catches a wrong
/// implementation is not *"it matches W3C"* but *"it does not match any distinguishable
/// lookalike"*.
#[derive(Debug, Clone, Copy)]
pub struct SoftLightCase {
    /// Backdrop.
    pub cb: f32,
    /// Source.
    pub cs: f32,
    /// The **correct** answer: the W3C/PDF cubic (`05` §2.2 form A).
    pub w3c: f32,
    /// The pure-sqrt variant. Must not match, where it is distinguishable.
    pub sqrt: f32,
    /// The Pegtop variant. Must not match, where it is distinguishable.
    pub pegtop: f32,
    /// The illusions.hu variant. Must not match, where it is distinguishable.
    pub illusions: f32,
}

impl SoftLightCase {
    /// The three lookalikes, named, for `10` §4.5's discriminating loop.
    #[must_use]
    pub const fn lookalikes(&self) -> [(&'static str, f32); 3] {
        [
            ("sqrt", self.sqrt),
            ("pegtop", self.pegtop),
            ("illusions", self.illusions),
        ]
    }
}

/// `05` §14.6's `helpers` block — the `05` §2.8 primitives, asserted independently of
/// any blend mode so a failure localises to `Lum`/`Sat`/`SetLum`/`SetSat` rather than
/// to "the non-separable modes are wrong".
#[derive(Debug, Clone, Default)]
pub struct HelperVectors {
    /// `(C, Lum(C))`.
    pub lum: Vec<(Rgb, f32)>,
    /// `(C, Sat(C))`.
    pub sat: Vec<(Rgb, f32)>,
    /// `(C, l, SetLum(C, l))`.
    pub set_lum: Vec<(Rgb, f32, Rgb)>,
    /// `(C, s, SetSat(C, s))`.
    pub set_sat: Vec<(Rgb, f32, Rgb)>,
}

/// One row of `05` §14.6's `dissolve.threshold` table.
///
/// Every field is asserted **bit-exactly** except `t`, which is exact by construction
/// (24 bits over 2²⁴) and therefore limited only by the fixture's printed digits.
#[derive(Debug, Clone, Copy, Deserialize)]
pub struct DissolveThresholdVector {
    /// Document-space x.
    pub x: i32,
    /// Document-space y.
    pub y: i32,
    /// Per-layer seed. Note `05` §14.6 uses `0` in three of four rows, which `05` §2.7
    /// forbids for a *layer* — see [`BlendVectors::load`]'s "Known gaps".
    pub seed: u32,
    /// The coordinate-mixing result, before the finalizer.
    pub mix: u32,
    /// `lowbias32(mix)`.
    pub h: u32,
    /// `f32(h >> 8) * (1.0 / 16777216.0)`.
    pub t: f64,
}

/// `05` §14.6's `dissolve` block.
///
/// `10` §4.3: *"Must be bit-exact — the dissolve hash… A mismatch is a porting error,
/// not a precision issue."*
#[derive(Debug, Clone, Default)]
pub struct DissolveVectors {
    /// `(input, lowbias32(input))` pairs, verifiable *"independently of the compositor,
    /// in all three languages, before any pixel is composited"*.
    pub lowbias32: Vec<(u32, u32)>,
    /// Full threshold rows.
    pub threshold: Vec<DissolveThresholdVector>,
}

/// The whole of `05` §14.6, typed.
#[derive(Debug, Clone)]
pub struct BlendVectors {
    /// `$schema` — [`SCHEMA_ID`].
    pub schema: String,
    /// The colour space the numbers are in. `05` §14.6: *"gamma-encoded document RGB,
    /// normalized [0,1]"* (Spine C8 / A2).
    pub space: String,
    /// `05` §14's conventions, carried in the data so a reader of the file alone can
    /// tell which of the competing definitions it encodes.
    pub conventions: BTreeMap<String, String>,
    /// §14.1 / §14.2.
    pub separable: SeparableVectors,
    /// §14.4.
    pub non_separable: NonSeparableVectors,
    /// §14.5.
    pub alpha_composite: Vec<AlphaCompositeVector>,
    /// §14.3.
    pub soft_light_variants: Vec<SoftLightCase>,
    /// §2.8's helper asserts.
    pub helpers: HelperVectors,
    /// §2.7's hash.
    pub dissolve: DissolveVectors,
}

// ---------------------------------------------------------------------------
// Wire shapes. Private: the public API above is typed, validated and 4CC-resolved.
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct RawFile {
    #[serde(rename = "$schema")]
    schema: String,
    space: String,
    #[serde(default)]
    conventions: BTreeMap<String, String>,
    separable: RawSeparable,
    #[serde(rename = "nonSeparable")]
    non_separable: RawNonSeparable,
    #[serde(rename = "alphaComposite")]
    alpha_composite: Vec<RawAlphaCase>,
    #[serde(rename = "softLightVariants")]
    soft_light_variants: RawSoftLight,
    #[serde(default)]
    helpers: RawHelpers,
    #[serde(default)]
    dissolve: RawDissolve,
}

#[derive(Deserialize)]
struct RawSeparable {
    #[serde(rename = "_pairs")]
    pairs: Vec<[f32; 2]>,
    #[serde(flatten)]
    modes: BTreeMap<String, Vec<f32>>,
}

#[derive(Deserialize)]
struct RawNonSeparable {
    #[serde(rename = "_triples")]
    triples: Vec<[[f32; 3]; 2]>,
    #[serde(flatten)]
    modes: BTreeMap<String, Vec<[f32; 3]>>,
}

#[derive(Deserialize)]
struct RawAlphaCase {
    mode: String,
    #[serde(rename = "Cb")]
    cb: f32,
    #[serde(rename = "Cs")]
    cs: f32,
    ab: f32,
    // `as` is a Rust keyword; the wire name is `05` §14.6's.
    #[serde(rename = "as")]
    alpha_s: f32,
    #[serde(rename = "Co")]
    co: f32,
    ao: f32,
    // Lower-case `co` is the premultiplied column; upper-case `Co` above is straight.
    // Serde renames are case-sensitive, so the two do not collide.
    #[serde(rename = "co")]
    co_premul: f32,
}

/// `_note` is documentation for a human reading the file; serde ignores unknown keys,
/// so it is deliberately not modelled.
#[derive(Deserialize)]
struct RawSoftLight {
    cases: Vec<RawSoftLightCase>,
}

#[derive(Deserialize)]
struct RawSoftLightCase {
    #[serde(rename = "Cb")]
    cb: f32,
    #[serde(rename = "Cs")]
    cs: f32,
    w3c: f32,
    sqrt: f32,
    pegtop: f32,
    illusions: f32,
}

#[derive(Deserialize, Default)]
struct RawHelpers {
    #[serde(rename = "Lum", default)]
    lum: Vec<([f32; 3], f32)>,
    #[serde(rename = "Sat", default)]
    sat: Vec<([f32; 3], f32)>,
    #[serde(rename = "SetLum", default)]
    set_lum: Vec<([f32; 3], f32, [f32; 3])>,
    #[serde(rename = "SetSat", default)]
    set_sat: Vec<([f32; 3], f32, [f32; 3])>,
}

#[derive(Deserialize, Default)]
struct RawDissolve {
    #[serde(default)]
    lowbias32: Vec<(u32, u32)>,
    #[serde(default)]
    threshold: Vec<DissolveThresholdVector>,
}

impl BlendVectors {
    /// The absolute path of the canonical fixture, derived from `CARGO_MANIFEST_DIR`.
    ///
    /// `10` §12.3 rule 6 — no writes outside `target/` or a `tempfile` directory — is
    /// why this is a read-only accessor and there is no writer anywhere in this module.
    #[must_use]
    pub fn fixture_path() -> PathBuf {
        repo_root().join(FIXTURE_REL_PATH)
    }

    /// Load and validate the canonical fixture from disk.
    ///
    /// # Errors
    ///
    /// I/O failure, malformed JSON, or any of [`Self::load`]'s validation failures.
    pub fn load_default() -> Result<Self, String> {
        let path = Self::fixture_path();
        Self::load_file(&path)
    }

    /// Load and validate a fixture from an explicit path.
    ///
    /// # Errors
    ///
    /// I/O failure, malformed JSON, or any of [`Self::load`]'s validation failures.
    pub fn load_file(path: &Path) -> Result<Self, String> {
        let text = std::fs::read_to_string(path).map_err(|e| {
            format!(
                "{}: {e}\n  This is 05 §14.6's vector set (09 §4 P0-22). Without it there \
                 is no oracle for compositing correctness.",
                path.display()
            )
        })?;
        Self::load(&text).map_err(|e| format!("{}: {e}", path.display()))
    }

    /// Parse and validate `05` §14.6's JSON.
    ///
    /// Validation is deliberately strict: an unknown 4CC, a ragged row, or a mode
    /// filed under the wrong separability is an error rather than a silently skipped
    /// entry. `10` §4.2's runner asserts *"the full agreement matrix"*, and a matrix
    /// with a quietly-dropped row reports green while testing less than it claims.
    ///
    /// # Known gaps in `05` §14.6's own JSON — reported, not repaired
    ///
    /// `05` §14.6 introduces its block as *"Schema and a **representative slice**"*, and
    /// says the full file *"lives at `crates/psyclone-core/tests/data/blend-vectors.json`
    /// and is generated by `tools/gen-blend-vectors`"*. Neither that file nor that
    /// generator exists in the tree, so the slice is all the data there is. Measured
    /// against §14's printed tables the slice omits:
    ///
    /// 1. **3 of 16 `(Cb, Cs)` pairs.** `_pairs` carries 13; §14.1 and §14.2 together
    ///    print 16. `(0.4, 0.6)`, `(0.1, 0.1)` and `(0.9, 0.9)` are absent, and with
    ///    them cells §14.2 prints — `ColorBurn(0.9,0.9) = 0.888889`,
    ///    `Exclusion(0.9,0.9) = 0.18`, `Divide(0.4,0.6) = 0.666667`.
    /// 2. **4 of 24 alpha-composite rows.** §14.5 prints 24; `alphaComposite` carries
    ///    20. Missing: `scrn` at `(αb,αs) = (1,1)` and `(0,1)`, `div ` at `(1,1)`, and
    ///    `over` at `(1,1)`. One of those — `scrn` at `αb = 0, αs = 1` — is an INV-C1
    ///    row, so the JSON tests INV-C1 on two modes where the table tests it on three.
    ///
    /// The slice is also *more* complete than the table in one place, consistently:
    /// §14.4 prints Darker/Lighter Color for only 3 of its 5 triples, while
    /// `nonSeparable` supplies all 5. The two extra pairs agree with `05` §2.6's
    /// formula, so this is the table being abridged, not the JSON being invented.
    ///
    /// Finally, three of the four `dissolve.threshold` rows use `seed = 0`, which
    /// `05` §2.7 forbids **for a layer** (*"the per-layer seed is drawn from
    /// `[1, 2³²−1]` and is never 0"*). Those rows exercise the `lowbias32(0) = 0` fixed
    /// point on purpose, so the loader does not reject them — but a validator that
    /// enforced the seed range on fixture input would, which is worth knowing before
    /// one is written.
    ///
    /// None of this is repaired here. `05` owns the vectors; inventing the missing
    /// cells in the loader would make the oracle its own authority.
    pub fn load(json: &str) -> Result<Self, String> {
        let raw: RawFile =
            serde_json::from_str(json).map_err(|e| format!("malformed JSON: {e}"))?;

        if raw.schema != SCHEMA_ID {
            return Err(format!(
                "$schema is {:?}, expected {SCHEMA_ID:?} (05 §14.6)",
                raw.schema
            ));
        }

        let separable = Self::build_separable(&raw.separable)?;
        let non_separable = Self::build_non_separable(&raw.non_separable)?;
        let alpha_composite = raw
            .alpha_composite
            .iter()
            .map(Self::build_alpha_case)
            .collect::<Result<Vec<_>, _>>()?;
        let soft_light_variants = raw
            .soft_light_variants
            .cases
            .iter()
            .map(|c| SoftLightCase {
                cb: c.cb,
                cs: c.cs,
                w3c: c.w3c,
                sqrt: c.sqrt,
                pegtop: c.pegtop,
                illusions: c.illusions,
            })
            .collect();

        Ok(Self {
            schema: raw.schema,
            space: raw.space,
            conventions: raw.conventions,
            separable,
            non_separable,
            alpha_composite,
            soft_light_variants,
            helpers: HelperVectors {
                lum: raw
                    .helpers
                    .lum
                    .iter()
                    .map(|(c, v)| (Rgb::from(*c), *v))
                    .collect(),
                sat: raw
                    .helpers
                    .sat
                    .iter()
                    .map(|(c, v)| (Rgb::from(*c), *v))
                    .collect(),
                set_lum: raw
                    .helpers
                    .set_lum
                    .iter()
                    .map(|(c, l, o)| (Rgb::from(*c), *l, Rgb::from(*o)))
                    .collect(),
                set_sat: raw
                    .helpers
                    .set_sat
                    .iter()
                    .map(|(c, s, o)| (Rgb::from(*c), *s, Rgb::from(*o)))
                    .collect(),
            },
            dissolve: DissolveVectors {
                lowbias32: raw.dissolve.lowbias32,
                threshold: raw.dissolve.threshold,
            },
        })
    }

    fn build_separable(raw: &RawSeparable) -> Result<SeparableVectors, String> {
        let pairs: Vec<(f32, f32)> = raw.pairs.iter().map(|p| (p[0], p[1])).collect();
        if pairs.is_empty() {
            return Err("separable._pairs is empty".to_owned());
        }
        let mut rows = Vec::with_capacity(raw.modes.len());
        for (key, values) in &raw.modes {
            let mode = resolve(key, "separable")?;
            if !mode.is_separable() || !mode.has_blend_function() {
                return Err(format!(
                    "separable.{key:?} names {}, which 05 §2.1 does not list as a separable \
                     blend function",
                    mode.key()
                ));
            }
            if values.len() != pairs.len() {
                return Err(format!(
                    "separable.{key:?} has {} values but _pairs has {}",
                    values.len(),
                    pairs.len()
                ));
            }
            rows.push(SeparableRow {
                mode,
                values: values.clone(),
            });
        }
        rows.sort_by_key(|r| r.mode.permutation_index());
        Ok(SeparableVectors { pairs, rows })
    }

    fn build_non_separable(raw: &RawNonSeparable) -> Result<NonSeparableVectors, String> {
        let triples: Vec<(Rgb, Rgb)> = raw
            .triples
            .iter()
            .map(|t| (Rgb::from(t[0]), Rgb::from(t[1])))
            .collect();
        if triples.is_empty() {
            return Err("nonSeparable._triples is empty".to_owned());
        }
        let mut rows = Vec::with_capacity(raw.modes.len());
        for (key, values) in &raw.modes {
            let mode = resolve(key, "nonSeparable")?;
            if mode.is_separable() {
                return Err(format!(
                    "nonSeparable.{key:?} names {}, which 05 §2.1 marks separable",
                    mode.key()
                ));
            }
            if values.len() != triples.len() {
                return Err(format!(
                    "nonSeparable.{key:?} has {} values but _triples has {}",
                    values.len(),
                    triples.len()
                ));
            }
            rows.push(NonSeparableRow {
                mode,
                values: values.iter().map(|v| Rgb::from(*v)).collect(),
            });
        }
        rows.sort_by_key(|r| r.mode.permutation_index());
        Ok(NonSeparableVectors { triples, rows })
    }

    fn build_alpha_case(raw: &RawAlphaCase) -> Result<AlphaCompositeVector, String> {
        let mode = resolve(&raw.mode, "alphaComposite")?;
        if !mode.has_blend_function() {
            return Err(format!(
                "alphaComposite names {}, which 05 §2.1 says has no blend function",
                mode.key()
            ));
        }
        Ok(AlphaCompositeVector {
            case: AlphaCase {
                mode,
                // §14.5's table is greyscale — one channel value used for all three.
                cb: Rgb::splat(raw.cb),
                cs: Rgb::splat(raw.cs),
                alpha_b: raw.ab,
                alpha_s: raw.alpha_s,
            },
            expected_co: raw.co,
            expected_ao: raw.ao,
            expected_co_premul: raw.co_premul,
        })
    }

    /// Total number of scalar expectations this fixture carries.
    ///
    /// Reported by the conformance test so a silently-shrinking fixture is visible in
    /// CI output rather than only in a diff.
    #[must_use]
    pub fn expectation_count(&self) -> usize {
        let sep: usize = self.separable.rows.iter().map(|r| r.values.len()).sum();
        let non_sep: usize = self
            .non_separable
            .rows
            .iter()
            .map(|r| r.values.len() * 3)
            .sum();
        sep + non_sep
            + self.alpha_composite.len() * 3
            + self.soft_light_variants.len()
            + self.helpers.lum.len()
            + self.helpers.sat.len()
            + self.helpers.set_lum.len() * 3
            + self.helpers.set_sat.len() * 3
            + self.dissolve.lowbias32.len()
            + self.dissolve.threshold.len() * 3
    }

    /// The `AlphaCase` inputs, for [`crate::conformance::BlendOracle::alpha_composite`].
    #[must_use]
    pub fn alpha_cases(&self) -> Vec<AlphaCase> {
        self.alpha_composite.iter().map(|v| v.case).collect()
    }

    /// The `(x, y, seed)` inputs of the dissolve threshold rows, for
    /// [`crate::conformance::BlendOracle::dissolve_hash`].
    #[must_use]
    pub fn dissolve_inputs(&self) -> Vec<(i32, i32, u32)> {
        self.dissolve
            .threshold
            .iter()
            .map(|r| (r.x, r.y, r.seed))
            .collect()
    }
}

fn resolve(key: &str, block: &str) -> Result<BlendMode, String> {
    BlendMode::from_key(key).ok_or_else(|| {
        format!(
            "{block}.{key:?} is not one of 04 §4.1's 28 blend keys. Note the significant \
             trailing spaces in \"mul \", \"div \", \"hue \", \"sat \", \"lum \"."
        )
    })
}

/// The repository root, derived from this crate's manifest directory.
///
/// `crates/psyclone-testkit` → `../..`. Used only to locate committed fixtures.
#[must_use]
pub fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_committed_fixture_loads_and_is_the_shape_05_14_6_describes() {
        let v = BlendVectors::load_default().expect("load tests/fixtures/blend-vectors.json");
        assert_eq!(v.schema, SCHEMA_ID);
        assert_eq!(v.space, "gamma-encoded document RGB, normalized [0,1]");
        // 09 §4 Phase 0 exit criterion 6: "all 20 separable modes and 4 non-separable".
        // 05 §2.1 marks six modes non-separable, and the fixture carries all six.
        assert_eq!(v.separable.rows.len(), 20);
        assert_eq!(v.non_separable.rows.len(), 6);
        assert_eq!(v.separable.pairs.len(), 13);
        assert_eq!(v.non_separable.triples.len(), 5);
        assert_eq!(v.alpha_composite.len(), 20);
        assert_eq!(v.soft_light_variants.len(), 5);
        assert_eq!(v.dissolve.lowbias32.len(), 5);
        assert_eq!(v.dissolve.threshold.len(), 4);
    }

    #[test]
    fn rows_arrive_in_05_2_1_permutation_order() {
        let v = BlendVectors::load_default().expect("load fixture");
        let idx: Vec<Option<u8>> = v
            .separable
            .rows
            .iter()
            .map(|r| r.mode.permutation_index())
            .collect();
        let mut sorted = idx.clone();
        sorted.sort_unstable();
        assert_eq!(
            idx, sorted,
            "10 §12.3 rule 3: iteration order is deterministic"
        );
        assert_eq!(v.separable.rows[0].mode, BlendMode::Normal);
    }

    #[test]
    fn the_conventions_block_records_which_definitions_the_file_encodes() {
        let v = BlendVectors::load_default().expect("load fixture");
        for key in [
            "colorDodgeColorBurn",
            "softLight",
            "hardMix",
            "divide",
            "darkerLighterColor",
        ] {
            assert!(v.conventions.contains_key(key), "missing convention {key}");
        }
        assert!(v.conventions["divide"].contains("OQ-05-04"));
    }

    #[test]
    fn an_unknown_4cc_is_an_error_not_a_skipped_row() {
        let bad = r#"{"$schema":"psyclone/test-vectors/blend-v1","space":"x",
          "separable":{"_pairs":[[0,0]],"nope":[0]},
          "nonSeparable":{"_triples":[[[0,0,0],[0,0,0]]]},
          "alphaComposite":[],"softLightVariants":{"cases":[]}}"#;
        let err = BlendVectors::load(bad).expect_err("must reject");
        assert!(err.contains("nope"), "got {err}");
    }

    #[test]
    fn a_ragged_row_is_an_error() {
        let bad = r#"{"$schema":"psyclone/test-vectors/blend-v1","space":"x",
          "separable":{"_pairs":[[0,0],[1,1]],"norm":[0]},
          "nonSeparable":{"_triples":[[[0,0,0],[0,0,0]]]},
          "alphaComposite":[],"softLightVariants":{"cases":[]}}"#;
        let err = BlendVectors::load(bad).expect_err("must reject");
        assert!(err.contains("1 values but _pairs has 2"), "got {err}");
    }

    #[test]
    fn a_non_separable_mode_filed_under_separable_is_an_error() {
        let bad = r#"{"$schema":"psyclone/test-vectors/blend-v1","space":"x",
          "separable":{"_pairs":[[0,0]],"hue ":[0]},
          "nonSeparable":{"_triples":[[[0,0,0],[0,0,0]]]},
          "alphaComposite":[],"softLightVariants":{"cases":[]}}"#;
        let err = BlendVectors::load(bad).expect_err("must reject");
        assert!(err.contains("separable blend function"), "got {err}");
    }

    #[test]
    fn the_divide_zero_flag_carries_both_oq_05_04_expectations() {
        assert_eq!(
            DivideZeroConvention::default().expected_divide_zero_zero(),
            0.0
        );
        assert_eq!(
            DivideZeroConvention::SourceGuardFirst.expected_divide_zero_zero(),
            1.0
        );
    }
}
