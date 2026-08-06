//! The golden-image harness.
//!
//! Spec: [`10-Testing-Strategy.md` §5] in full. `09` §4 P0-21.
//!
//! # The rule this module exists to make structural
//!
//! > **A golden is never blessed from our own output unless an independent authority
//! > verified that output first, and the evidence is committed alongside it.**
//! > — `10` §5.2
//!
//! CLAUDE.md §9 states the failure mode: "Regenerating a golden to make a test pass
//! converts a correctness suite into a tautology." A comment saying so is not
//! enforcement. Four mechanisms are:
//!
//! 1. **[`compare`] and [`assert_golden`] cannot write an `expect.png`.** There is no
//!    code path from the assertion to the baseline. A missing golden is a hard failure
//!    with the message `10` §5.3 specifies, not an auto-create.
//! 2. **Blessing is a different binary** (`golden-bless`, `pnpm golden:bless`) that
//!    refuses without `--origin`, and for `human-blessed` refuses without an
//!    `--evidence` path **that exists on disk**.
//! 3. **`origin = "reference-impl"` names a generator that shares no code with
//!    `psyclone-core`.** `tools/gen-golden` is a separate crate and
//!    `tools/arch-check` asserts `cargo tree -p gen-golden` contains no
//!    `psyclone-core` — `10` §5.2: "a shared dependency destroys that property."
//! 4. **`human-blessed` goldens expire.** `10` §5.2's bootstrapping clause permits them
//!    freely in Phases 0–1 but requires `blessed_until`, and "the harness **fails the
//!    build** on an expired blessing not yet re-derived." [`Provenance::check_expiry`]
//!    is that check, and it runs inside [`compare`] — before any pixel is looked at, so
//!    an expired golden cannot pass by being correct.

pub mod color;
pub mod image;

use std::fmt;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

pub use image::{AMPLIFY_16X, DeltaMap, Image, Triptych, max_alpha_delta_levels, write_triptych};

/// Where a golden came from. `10` §5.2's table.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Origin {
    /// Photoshop's own composite stored in the PSD (`07` §13.3). **Strongly
    /// preferred** — the reference implementation authored it, so no further
    /// verification is required beyond the file's own gates.
    PsdComposite,
    /// An **independently written** implementation — `tools/gen-golden`, sharing no
    /// code with `psyclone-core`. Its conformance run must be green and its commit
    /// hash recorded.
    ReferenceImpl,
    /// A human looked and approved. **Last resort**: needs a committed evidence note
    /// and two approvers, and it expires.
    HumanBlessed,
}

impl Origin {
    /// Whether this origin requires a committed evidence note (`10` §5.2).
    #[must_use]
    pub const fn requires_evidence(self) -> bool {
        matches!(self, Self::HumanBlessed)
    }

    /// Whether this origin must carry a `blessed_until` expiry (`10` §5.2's
    /// "Bootstrapping honesty": "A temporary compromise with no scheduled end is a
    /// permanent one").
    #[must_use]
    pub const fn expires(self) -> bool {
        matches!(self, Self::HumanBlessed)
    }

    /// The `case.toml` spelling.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::PsdComposite => "psd-composite",
            Self::ReferenceImpl => "reference-impl",
            Self::HumanBlessed => "human-blessed",
        }
    }
}

/// `10` §5.2's provenance block — the anti-circularity record.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Provenance {
    /// Source of truth for this golden.
    pub origin: Origin,
    /// `tools/gen-golden@<commit>` for `reference-impl`; the corpus file for
    /// `psd-composite`; free text otherwise.
    pub generator: Option<String>,
    /// Who blessed it.
    pub blessed_by: Option<String>,
    /// ISO date.
    pub blessed_at: Option<String>,
    /// Path, relative to the repo root, of the committed evidence note. Mandatory for
    /// `human-blessed`.
    pub evidence: Option<PathBuf>,
    /// The phase after which this blessing is invalid, e.g. `"phase-2"`. Mandatory for
    /// `human-blessed`.
    pub blessed_until: Option<String>,
}

/// The phase the repository is currently in, for expiry checks.
///
/// Read from `PSYCLONE_PHASE` so CI can advance it without editing 300 case files;
/// defaults to `phase-0`.
#[must_use]
pub fn current_phase() -> String {
    std::env::var("PSYCLONE_PHASE").unwrap_or_else(|_| "phase-0".to_owned())
}

fn phase_ordinal(p: &str) -> Option<u32> {
    p.strip_prefix("phase-")?.parse().ok()
}

impl Provenance {
    /// Structural validation of the provenance block itself, independent of pixels.
    ///
    /// # Errors
    ///
    /// A description of what is missing. `10` §5.2's requirements are not advisory:
    /// a `human-blessed` golden with no evidence note is exactly the tautology the
    /// section exists to prevent.
    pub fn validate(&self, repo_root: &Path) -> Result<(), String> {
        if self.origin.requires_evidence() {
            let Some(path) = &self.evidence else {
                return Err(format!(
                    "origin = \"{}\" requires `provenance.evidence` naming a committed note \
                     (10 §5.2). Read §5.2 before adding one.",
                    self.origin.as_str()
                ));
            };
            let abs = repo_root.join(path);
            if !abs.is_file() {
                return Err(format!(
                    "provenance.evidence points at {} which does not exist. A blessing whose \
                     evidence is missing is not a blessing (10 §5.2).",
                    abs.display()
                ));
            }
        }
        if self.origin.expires() && self.blessed_until.is_none() {
            return Err(
                "origin = \"human-blessed\" requires `provenance.blessed_until` (10 §5.2: \
                 \"A temporary compromise with no scheduled end is a permanent one\")."
                    .to_owned(),
            );
        }
        if self.origin == Origin::ReferenceImpl && self.generator.is_none() {
            return Err(
                "origin = \"reference-impl\" requires `provenance.generator` recording the \
                 generator's commit hash (10 §5.2)."
                    .to_owned(),
            );
        }
        Ok(())
    }

    /// **The expiry gate.** `10` §5.2: "the harness fails the build on an expired
    /// blessing not yet re-derived from a `psd-composite` or `reference-impl` source."
    ///
    /// # Errors
    ///
    /// When `blessed_until` names a phase the repository has already passed.
    pub fn check_expiry(&self, phase: &str) -> Result<(), String> {
        let Some(until) = &self.blessed_until else {
            return Ok(());
        };
        let (Some(now), Some(deadline)) = (phase_ordinal(phase), phase_ordinal(until)) else {
            return Err(format!(
                "unparseable phase: blessed_until = {until:?}, current = {phase:?} \
                 (expected \"phase-N\")"
            ));
        };
        if now >= deadline {
            return Err(format!(
                "this golden's blessing expired at {until} and the repository is at {phase}. \
                 Re-derive it from a psd-composite or reference-impl source (10 §5.2); \
                 extending the date is not a fix."
            ));
        }
        Ok(())
    }
}

/// Per-case tolerances. `10` §5.3: **per-test overrides only, never a global
/// tolerance**, defaulting to `07` §13.3.2's "Exact" tier.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Tolerance {
    /// Mean ΔE2000 ceiling.
    #[serde(default = "Tolerance::default_mean")]
    pub mean_de2000: f64,
    /// P99.9 ΔE2000 ceiling.
    #[serde(default = "Tolerance::default_p999")]
    pub p999_de2000: f64,
    /// Max ΔE2000 ceiling.
    #[serde(default = "Tolerance::default_max")]
    pub max_de2000: f64,
    /// Alpha ceiling, in **output levels**, compared separately.
    #[serde(default = "Tolerance::default_alpha")]
    pub alpha_max: u32,
    /// Why this case needs a looser tier. `10` §5.3: "a tolerance without a reason
    /// fails schema validation."
    #[serde(default)]
    pub reason: Option<String>,
}

impl Tolerance {
    const fn default_mean() -> f64 {
        0.5
    }
    const fn default_p999() -> f64 {
        1.0
    }
    const fn default_max() -> f64 {
        2.0
    }
    const fn default_alpha() -> u32 {
        1
    }

    /// Whether this tolerance is looser than `07` §13.3.2's Exact tier.
    #[must_use]
    pub fn is_relaxed(&self) -> bool {
        self.mean_de2000 > Self::default_mean()
            || self.p999_de2000 > Self::default_p999()
            || self.max_de2000 > Self::default_max()
            || self.alpha_max > Self::default_alpha()
    }
}

impl Default for Tolerance {
    fn default() -> Self {
        Self {
            mean_de2000: Self::default_mean(),
            p999_de2000: Self::default_p999(),
            max_de2000: Self::default_max(),
            alpha_max: Self::default_alpha(),
            reason: None,
        }
    }
}

/// Dimensions of a case document.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct CaseSize {
    /// Width in pixels.
    pub width: u32,
    /// Height in pixels.
    pub height: u32,
}

/// The `[case]` table of a `case.toml`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CaseSpec {
    /// `<subject>--<variant>--<depth>` (`10` §5.1).
    pub id: String,
    /// Document size.
    pub size: CaseSize,
    /// `u8` / `u16` / `f32`. Mandatory because **A6 makes the render target
    /// depth-dependent** (`10` §5.1).
    pub depth: String,
    /// Working space. Phase 0 supports `sRGB` only.
    pub space: String,
    /// `"document"` (ADR-009 / A2) or `"1.00"` for the linear permutation.
    #[serde(default = "CaseSpec::default_gamma")]
    pub blend_gamma: String,
    /// **Spine A1**: a case may pin a non-default storage tile size. It is a
    /// *per-store* value, and this is the field that proves it — a case at
    /// `tile_size = 256` must produce the same composite as one at 128.
    #[serde(default)]
    pub tile_size: Option<u16>,
}

impl CaseSpec {
    fn default_gamma() -> String {
        "document".to_owned()
    }
}

/// A fully-parsed `case.toml` plus the directory it lives in.
#[derive(Debug, Clone)]
pub struct Case {
    /// The `[case]` table.
    pub spec: CaseSpec,
    /// The `[provenance]` table.
    pub provenance: Provenance,
    /// The `[tolerance]` table.
    pub tolerance: Tolerance,
    /// Directory containing `case.toml`, `expect.png` and `meta.json`.
    pub dir: PathBuf,
}

#[derive(Deserialize)]
struct CaseFile {
    case: CaseSpec,
    provenance: Provenance,
    #[serde(default)]
    tolerance: Tolerance,
}

impl Case {
    /// Load and structurally validate a case directory.
    ///
    /// # Errors
    ///
    /// A missing or malformed `case.toml`, a tolerance relaxed without a reason, or a
    /// provenance block that does not satisfy `10` §5.2.
    pub fn load(dir: &Path, repo_root: &Path) -> Result<Self, String> {
        let toml_path = dir.join("case.toml");
        let text = std::fs::read_to_string(&toml_path)
            .map_err(|e| format!("{}: {e}", toml_path.display()))?;
        let parsed: CaseFile =
            toml::from_str(&text).map_err(|e| format!("{}: {e}", toml_path.display()))?;

        if parsed.tolerance.is_relaxed() && parsed.tolerance.reason.is_none() {
            return Err(format!(
                "{}: tolerance is looser than 07 §13.3.2's Exact tier but carries no \
                 `tolerance.reason`. 10 §5.3: \"a tolerance without a reason fails schema \
                 validation.\"",
                toml_path.display()
            ));
        }
        if let Some(ts) = parsed.case.tile_size
            && ![64_u16, 128, 256, 512].contains(&ts)
        {
            return Err(format!(
                "{}: tile_size = {ts} is outside Spine A1 rule 3's permitted set \
                 {{64,128,256,512}}",
                toml_path.display()
            ));
        }
        parsed
            .provenance
            .validate(repo_root)
            .map_err(|e| format!("{}: {e}", toml_path.display()))?;

        Ok(Self {
            spec: parsed.case,
            provenance: parsed.provenance,
            tolerance: parsed.tolerance,
            dir: dir.to_path_buf(),
        })
    }

    /// Path of the blessed image. **`10` §5.1: `baseline/` is the only place a blessed
    /// image may live**, so the case directory holds the recipe and the baseline holds
    /// the truth.
    #[must_use]
    pub fn expect_path(&self, repo_root: &Path) -> PathBuf {
        repo_root
            .join("tests/golden/baseline")
            .join(format!("{}.png", self.spec.id.replace('/', "__")))
    }

    /// Directory for failure artefacts. Gitignored (`10` §5.1).
    #[must_use]
    pub fn artifact_dir(&self, repo_root: &Path) -> PathBuf {
        repo_root
            .join("tests/golden/artifacts")
            .join(self.spec.id.replace('/', "__"))
    }
}

/// What a comparison measured. `10` §5.3's reported set.
#[derive(Debug, Clone)]
pub struct GoldenOutcome {
    /// Mean ΔE2000.
    pub mean_de: f64,
    /// P99.9 ΔE2000.
    pub p999_de: f64,
    /// Max ΔE2000.
    pub max_de: f64,
    /// Pixels above the P99.9 threshold.
    pub over_threshold: usize,
    /// Bounding box of those pixels.
    pub worst_box: Option<(u32, u32, u32, u32)>,
    /// Max alpha difference in output levels, compared separately.
    pub alpha_max_levels: u32,
}

impl GoldenOutcome {
    /// Whether every measured figure is within the case's tolerance.
    #[must_use]
    pub fn passes(&self, t: &Tolerance) -> bool {
        self.mean_de <= t.mean_de2000
            && self.p999_de <= t.p999_de2000
            && self.max_de <= t.max_de2000
            && self.alpha_max_levels <= t.alpha_max
    }
}

/// Why a comparison did not pass.
#[derive(Debug)]
pub enum GoldenFailure {
    /// No blessed image exists. **Never auto-created** — `10` §5.2.
    MissingGolden {
        /// Case id.
        case_id: String,
        /// Where the harness looked.
        path: PathBuf,
        /// Underlying I/O message.
        detail: String,
    },
    /// The blessing has expired (`10` §5.2 bootstrapping honesty).
    ExpiredBlessing {
        /// Case id.
        case_id: String,
        /// What `check_expiry` said.
        detail: String,
    },
    /// Different dimensions — never a tolerance question.
    SizeMismatch {
        /// Case id.
        case_id: String,
        /// `(width, height)` of the golden.
        expected: (u32, u32),
        /// `(width, height)` of our output.
        actual: (u32, u32),
    },
    /// Measured, and outside tolerance.
    OutOfTolerance {
        /// Case id.
        case_id: String,
        /// The measurements.
        outcome: Box<GoldenOutcome>,
        /// Where the triptych was written, if it could be.
        artifacts: Option<PathBuf>,
    },
}

impl fmt::Display for GoldenFailure {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::MissingGolden {
                case_id,
                path,
                detail,
            } => write!(
                f,
                "missing golden for {case_id}: {detail}\n  looked in: {}\n  \
                 Goldens are never auto-created. Use `pnpm golden:bless --case {case_id}` \
                 and read 10 §5.2 first — an unverified golden is worse than no golden.",
                path.display()
            ),
            Self::ExpiredBlessing { case_id, detail } => {
                write!(f, "golden {case_id}: {detail}")
            }
            Self::SizeMismatch {
                case_id,
                expected,
                actual,
            } => write!(
                f,
                "golden {case_id}: size mismatch — expected {expected:?}, got {actual:?}"
            ),
            Self::OutOfTolerance {
                case_id,
                outcome,
                artifacts,
            } => write!(
                f,
                "golden {case_id} failed\n  mean ΔE {:.3}  P99.9 {:.3}  max {:.3}  \
                 alphaΔ {} levels\n  {} px over threshold, worst {:?}\n  artefacts: {}",
                outcome.mean_de,
                outcome.p999_de,
                outcome.max_de,
                outcome.alpha_max_levels,
                outcome.over_threshold,
                outcome.worst_box,
                artifacts
                    .as_ref()
                    .map_or_else(|| "<none>".to_owned(), |p| p.display().to_string())
            ),
        }
    }
}

/// Compare `actual` against the case's blessed golden.
///
/// This is the whole harness, minus the panic. It **cannot create a golden** — there is
/// deliberately no write path to `tests/golden/baseline/` in this function or anything
/// it calls.
///
/// # Errors
///
/// [`GoldenFailure`]. Note the ordering: expiry is checked **before** the pixels, so an
/// expired `human-blessed` golden fails even when the output happens to match it.
pub fn compare(
    case: &Case,
    actual: &Image,
    repo_root: &Path,
) -> Result<GoldenOutcome, GoldenFailure> {
    case.provenance
        .check_expiry(&current_phase())
        .map_err(|detail| GoldenFailure::ExpiredBlessing {
            case_id: case.spec.id.clone(),
            detail,
        })?;

    let path = case.expect_path(repo_root);
    let expected = Image::load_png(&path).map_err(|detail| GoldenFailure::MissingGolden {
        case_id: case.spec.id.clone(),
        path: path.clone(),
        detail,
    })?;

    if expected.size() != actual.size() {
        return Err(GoldenFailure::SizeMismatch {
            case_id: case.spec.id.clone(),
            expected: expected.size(),
            actual: actual.size(),
        });
    }

    let d = DeltaMap::compute(&expected, actual);
    let t = &case.tolerance;
    let outcome = GoldenOutcome {
        mean_de: d.mean(),
        p999_de: d.percentile(99.9),
        max_de: d.max(),
        over_threshold: d.count_above(t.p999_de2000),
        worst_box: d.bbox_above(t.p999_de2000),
        alpha_max_levels: max_alpha_delta_levels(&expected, actual),
    };

    if outcome.passes(t) {
        return Ok(outcome);
    }

    // `10` §5.3: the triptych is not a nicety.
    let dir = case.artifact_dir(repo_root);
    let artifacts = write_triptych(
        &dir,
        &Triptych {
            expected: &expected,
            actual,
            diff: d.amplified(AMPLIFY_16X),
            boxed: outcome.worst_box,
        },
        &meta_json(case, &outcome),
    )
    .ok();

    Err(GoldenFailure::OutOfTolerance {
        case_id: case.spec.id.clone(),
        outcome: Box::new(outcome),
        artifacts,
    })
}

/// `10` §5.1 / **ADR-018 rule 2**: every golden records the backend, the GPU vendor and
/// the driver version, "because a diff that appears on one vendor and not another is a
/// different bug from one that appears everywhere."
///
/// Phase 0 has no GPU (`09` §4 Phase 0 scope-out), so the backend is `cpu` and the
/// adapter fields are explicitly `unknown` rather than absent — an absent field reads
/// as an oversight, an `unknown` reads as a fact.
#[must_use]
pub fn meta_json(case: &Case, outcome: &GoldenOutcome) -> String {
    let commit = std::env::var("GITHUB_SHA").unwrap_or_else(|_| "local".to_owned());
    format!(
        r#"{{
  "caseId": {:?},
  "backend": "cpu",
  "adapter": {:?},
  "driver": {:?},
  "os": {:?},
  "depth": {:?},
  "tileSize": {},
  "commit": {:?},
  "phase": {:?},
  "meanDeltaE2000": {:.6},
  "p999DeltaE2000": {:.6},
  "maxDeltaE2000": {:.6},
  "alphaMaxLevels": {}
}}
"#,
        case.spec.id,
        std::env::var("PSYCLONE_GPU_ADAPTER").unwrap_or_else(|_| "unknown".to_owned()),
        std::env::var("PSYCLONE_GPU_DRIVER").unwrap_or_else(|_| "unknown".to_owned()),
        std::env::consts::OS,
        case.spec.depth,
        case.spec
            .tile_size
            .map_or("null".to_owned(), |t| t.to_string()),
        commit,
        current_phase(),
        outcome.mean_de,
        outcome.p999_de,
        outcome.max_de,
        outcome.alpha_max_levels,
    )
}

/// [`compare`], but panicking with `10` §5.3's diagnostic — the form a `#[test]` uses.
///
/// # Panics
///
/// On any [`GoldenFailure`]. That is the contract: a golden test reports by failing.
pub fn assert_golden(case: &Case, actual: &Image, repo_root: &Path) -> GoldenOutcome {
    match compare(case, actual, repo_root) {
        Ok(o) => o,
        Err(e) => panic!("{e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn human_blessed_without_evidence_is_rejected() {
        let p = Provenance {
            origin: Origin::HumanBlessed,
            generator: None,
            blessed_by: Some("arch".into()),
            blessed_at: Some("2026-08-06".into()),
            evidence: None,
            blessed_until: Some("phase-2".into()),
        };
        let err = p.validate(Path::new("/nonexistent")).unwrap_err();
        assert!(err.contains("evidence"), "got {err}");
    }

    #[test]
    fn human_blessed_with_a_missing_evidence_file_is_rejected() {
        let p = Provenance {
            origin: Origin::HumanBlessed,
            generator: None,
            blessed_by: Some("arch".into()),
            blessed_at: None,
            evidence: Some(PathBuf::from("docs/assets/golden-evidence/x.md")),
            blessed_until: Some("phase-2".into()),
        };
        // 10 §5.2: a blessing whose evidence is missing is not a blessing.
        let err = p.validate(Path::new("/nonexistent")).unwrap_err();
        assert!(err.contains("does not exist"), "got {err}");
    }

    #[test]
    fn human_blessed_without_expiry_is_rejected() {
        // The evidence gate runs first, so this case needs a real file to reach the
        // expiry gate at all.
        let root = std::env::temp_dir().join(format!("psy-prov-{}", std::process::id()));
        let evidence = root.join("evidence.md");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(&evidence, "checked against a printed swatch\n").unwrap();

        let p = Provenance {
            origin: Origin::HumanBlessed,
            generator: None,
            blessed_by: Some("arch".into()),
            blessed_at: None,
            evidence: Some(PathBuf::from("evidence.md")),
            blessed_until: None,
        };
        let err = p.validate(&root).unwrap_err();
        let _ = std::fs::remove_dir_all(&root);
        assert!(err.contains("blessed_until"), "got {err}");
    }

    #[test]
    fn reference_impl_without_a_generator_hash_is_rejected() {
        let p = Provenance {
            origin: Origin::ReferenceImpl,
            generator: None,
            blessed_by: None,
            blessed_at: None,
            evidence: None,
            blessed_until: None,
        };
        let err = p.validate(Path::new("/")).unwrap_err();
        assert!(err.contains("generator"), "got {err}");
    }

    #[test]
    fn psd_composite_needs_nothing_beyond_the_file() {
        // 10 §5.2: "None beyond the file's gates — the reference implementation
        // authored it. Strongly preferred."
        let p = Provenance {
            origin: Origin::PsdComposite,
            generator: None,
            blessed_by: None,
            blessed_at: None,
            evidence: None,
            blessed_until: None,
        };
        assert!(p.validate(Path::new("/")).is_ok());
    }

    #[test]
    fn an_expired_blessing_fails_the_build() {
        let p = Provenance {
            origin: Origin::HumanBlessed,
            generator: None,
            blessed_by: Some("arch".into()),
            blessed_at: Some("2026-08-06".into()),
            evidence: Some(PathBuf::from("x.md")),
            blessed_until: Some("phase-2".into()),
        };
        assert!(p.check_expiry("phase-0").is_ok(), "not yet expired");
        assert!(p.check_expiry("phase-1").is_ok(), "not yet expired");
        let err = p.check_expiry("phase-2").unwrap_err();
        assert!(err.contains("expired"), "got {err}");
        assert!(p.check_expiry("phase-3").is_err());
    }

    #[test]
    fn a_relaxed_tolerance_is_detected() {
        assert!(!Tolerance::default().is_relaxed());
        let t = Tolerance {
            max_de2000: 5.0,
            ..Tolerance::default()
        };
        assert!(t.is_relaxed());
    }
}
