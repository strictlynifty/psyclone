//! Integration tests for the golden-image harness.
//!
//! Spec: [`10-Testing-Strategy.md` §5]. These test **the harness**, not the compositor
//! — Phase 0 has no compositor (`09` §4 Phase 0 scope-out).
//!
//! `09` §4 Phase 0 **exit criterion 7**: "A deliberately mismatched pair of PNGs
//! produces a **triptych artefact** (ours / theirs / amplified diff with the worst
//! region boxed) attached to the CI run, with mean/P99.9/max ΔE2000 and a separate
//! alpha figure." That is [`mismatched_pair_emits_a_triptych_with_the_worst_region_boxed`].

use std::path::{Path, PathBuf};

use psyclone_testkit::golden::{
    Case, DeltaMap, GoldenFailure, Image, assert_golden, compare, max_alpha_delta_levels,
};

/// A scratch repo root, so no test can touch `tests/golden/baseline/` — the one
/// directory `10` §5.1 says a blessed image may live in.
struct TempRoot(PathBuf);

impl TempRoot {
    fn new(name: &str) -> Self {
        let dir =
            std::env::temp_dir().join(format!("psyclone-golden-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("tests/golden/baseline")).expect("mkdir baseline");
        std::fs::create_dir_all(dir.join("tests/golden/cases")).expect("mkdir cases");
        Self(dir)
    }

    fn path(&self) -> &Path {
        &self.0
    }

    /// Write a case directory with the given `case.toml` body.
    fn write_case(&self, id: &str, toml_body: &str) -> PathBuf {
        let dir = self.0.join("tests/golden/cases").join(id);
        std::fs::create_dir_all(&dir).expect("mkdir case");
        std::fs::write(dir.join("case.toml"), toml_body).expect("write case.toml");
        dir
    }

    /// Bless an image directly, bypassing the CLI. Only legitimate here because these
    /// are harness self-tests over synthetic fixtures in a temp directory — nothing
    /// under `tests/golden/baseline/` in the repository is written by any test.
    fn seed_baseline(&self, id: &str, img: &Image) {
        let p = self
            .0
            .join("tests/golden/baseline")
            .join(format!("{}.png", id.replace('/', "__")));
        img.save_png(&p).expect("seed baseline");
    }
}

impl Drop for TempRoot {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

const PSD_COMPOSITE_CASE: &str = r#"
[case]
id = "harness/flat-grey--opaque--8bit"
size = { width = 64, height = 64 }
depth = "u8"
space = "sRGB"
blend_gamma = "document"
tile_size = 128

[provenance]
origin = "psd-composite"
generator = "tests/fixtures/synthetic"

[tolerance]
mean_de2000 = 0.5
p999_de2000 = 1.0
max_de2000 = 2.0
alpha_max = 1
"#;

fn flat_grey() -> Image {
    Image::filled(64, 64, [128, 128, 128, 255])
}

#[test]
fn identical_images_pass_within_the_exact_tier() {
    let root = TempRoot::new("identical");
    let dir = root.write_case("harness/flat-grey--opaque--8bit", PSD_COMPOSITE_CASE);
    let case = Case::load(&dir, root.path()).expect("case loads");
    root.seed_baseline(&case.spec.id, &flat_grey());

    let outcome = assert_golden(&case, &flat_grey(), root.path());
    assert_eq!(outcome.mean_de, 0.0);
    assert_eq!(outcome.max_de, 0.0);
    assert_eq!(outcome.alpha_max_levels, 0);
    assert_eq!(outcome.over_threshold, 0);
}

/// `09` §4 Phase 0 exit criterion 7.
#[test]
fn mismatched_pair_emits_a_triptych_with_the_worst_region_boxed() {
    let root = TempRoot::new("triptych");
    let dir = root.write_case("harness/flat-grey--opaque--8bit", PSD_COMPOSITE_CASE);
    let case = Case::load(&dir, root.path()).expect("case loads");
    root.seed_baseline(&case.spec.id, &flat_grey());

    // A deliberately wrong 8×8 patch in a known place.
    let mut actual = flat_grey();
    for y in 20..28 {
        for x in 12..20 {
            actual.set_pixel(x, y, [255, 0, 0, 255]);
        }
    }

    let err = compare(&case, &actual, root.path()).expect_err("must fail");
    let GoldenFailure::OutOfTolerance {
        outcome, artifacts, ..
    } = err
    else {
        panic!("expected OutOfTolerance, got {err}");
    };

    // mean / P99.9 / max are all reported (10 §5.3).
    assert!(outcome.mean_de > 0.0);
    assert!(outcome.max_de > outcome.mean_de, "max must exceed mean");
    assert!(outcome.over_threshold >= 64, "8x8 patch = 64 px");
    assert_eq!(
        outcome.worst_box,
        Some((12, 20, 8, 8)),
        "the worst region must be located exactly"
    );

    // The triptych exists, is three panels wide plus two gutters, and carries meta.
    let png = artifacts.expect("triptych written");
    assert!(png.is_file(), "{} missing", png.display());
    let trip = Image::load_png(&png).expect("triptych decodes");
    assert_eq!(trip.width, 64 * 3 + 8 * 2);
    assert_eq!(trip.height, 64);

    let meta = std::fs::read_to_string(png.with_file_name("meta.json")).expect("meta.json");
    // ADR-018 rule 2: backend / adapter / driver / OS recorded.
    for key in ["backend", "adapter", "driver", "os", "commit", "tileSize"] {
        assert!(meta.contains(key), "meta.json missing {key}: {meta}");
    }
}

/// `10` §5.3: alpha is compared **separately, in output levels**. "A composite right in
/// RGB and wrong in alpha looks identical over white and is a real bug."
#[test]
fn alpha_is_compared_separately_from_colour() {
    let a = Image::filled(8, 8, [10, 20, 30, 255]);
    let b = Image::filled(8, 8, [10, 20, 30, 250]);

    // Identical in Lab...
    let d = DeltaMap::compute(&a, &b);
    assert_eq!(d.max(), 0.0, "RGB is identical");
    // ...and caught anyway.
    assert_eq!(max_alpha_delta_levels(&a, &b), 5);

    let root = TempRoot::new("alpha");
    let dir = root.write_case("harness/flat-grey--opaque--8bit", PSD_COMPOSITE_CASE);
    let case = Case::load(&dir, root.path()).expect("case loads");
    root.seed_baseline(&case.spec.id, &Image::filled(64, 64, [10, 20, 30, 255]));
    let err = compare(
        &case,
        &Image::filled(64, 64, [10, 20, 30, 250]),
        root.path(),
    )
    .expect_err("alpha drift must fail even when ΔE is zero");
    assert!(matches!(err, GoldenFailure::OutOfTolerance { .. }));
}

/// **The anti-circularity rule, structurally.** `10` §5.2 / CLAUDE.md §9.
#[test]
fn a_missing_golden_is_never_auto_created() {
    let root = TempRoot::new("missing");
    let dir = root.write_case("harness/flat-grey--opaque--8bit", PSD_COMPOSITE_CASE);
    let case = Case::load(&dir, root.path()).expect("case loads");

    let err = compare(&case, &flat_grey(), root.path()).expect_err("must fail");
    let msg = err.to_string();
    assert!(msg.contains("Goldens are never auto-created"), "got {msg}");
    assert!(msg.contains("golden:bless"), "got {msg}");
    assert!(msg.contains("10 §5.2"), "got {msg}");

    // And nothing was written.
    assert!(
        !case.expect_path(root.path()).exists(),
        "compare() must have no write path to the baseline"
    );
}

#[test]
fn a_size_mismatch_is_not_a_tolerance_question() {
    let root = TempRoot::new("size");
    let dir = root.write_case("harness/flat-grey--opaque--8bit", PSD_COMPOSITE_CASE);
    let case = Case::load(&dir, root.path()).expect("case loads");
    root.seed_baseline(&case.spec.id, &flat_grey());

    let err = compare(
        &case,
        &Image::filled(32, 32, [128, 128, 128, 255]),
        root.path(),
    )
    .expect_err("must fail");
    assert!(
        matches!(err, GoldenFailure::SizeMismatch { .. }),
        "got {err}"
    );
}

/// `10` §5.3: "a tolerance without a reason fails schema validation."
#[test]
fn a_relaxed_tolerance_without_a_reason_fails_to_load() {
    let root = TempRoot::new("tolerance");
    let dir = root.write_case(
        "harness/loose--novariant--8bit",
        r#"
[case]
id = "harness/loose--novariant--8bit"
size = { width = 8, height = 8 }
depth = "u8"
space = "sRGB"

[provenance]
origin = "psd-composite"

[tolerance]
max_de2000 = 9.0
"#,
    );
    let err = Case::load(&dir, root.path()).expect_err("must refuse");
    assert!(err.contains("tolerance.reason"), "got {err}");
}

/// Spine A1 rule 3 reaches into the golden schema too: a case may pin a non-default
/// storage tile size, but only a permitted one.
#[test]
fn a_case_cannot_pin_an_unpermitted_tile_size() {
    let root = TempRoot::new("tilesize");
    let dir = root.write_case(
        "harness/badtile--novariant--8bit",
        r#"
[case]
id = "harness/badtile--novariant--8bit"
size = { width = 8, height = 8 }
depth = "u8"
space = "sRGB"
tile_size = 100

[provenance]
origin = "psd-composite"
"#,
    );
    let err = Case::load(&dir, root.path()).expect_err("must refuse");
    assert!(err.contains("Spine A1"), "got {err}");
}

/// `10` §5.2 bootstrapping honesty: an expired `human-blessed` golden fails **before**
/// the pixels are looked at, so it cannot pass by happening to be correct.
#[test]
fn an_expired_human_blessing_fails_even_when_the_pixels_match() {
    let root = TempRoot::new("expired");
    let evidence = root.path().join("docs/assets/golden-evidence/harness.md");
    std::fs::create_dir_all(evidence.parent().expect("parent")).expect("mkdir evidence");
    std::fs::write(&evidence, "checked against a printed swatch\n").expect("write evidence");

    let dir = root.write_case(
        "harness/expired--novariant--8bit",
        r#"
[case]
id = "harness/expired--novariant--8bit"
size = { width = 64, height = 64 }
depth = "u8"
space = "sRGB"

[provenance]
origin = "human-blessed"
blessed_by = "arch"
blessed_at = "2026-08-06"
evidence = "docs/assets/golden-evidence/harness.md"
blessed_until = "phase-1"
"#,
    );
    let case = Case::load(&dir, root.path()).expect("case loads");
    root.seed_baseline(&case.spec.id, &flat_grey());

    // Byte-identical output...
    unsafe { std::env::set_var("PSYCLONE_PHASE", "phase-2") };
    let err = compare(&case, &flat_grey(), root.path()).expect_err("expired blessing must fail");
    unsafe { std::env::remove_var("PSYCLONE_PHASE") };
    assert!(
        matches!(err, GoldenFailure::ExpiredBlessing { .. }),
        "got {err}"
    );
    assert!(err.to_string().contains("expired"), "got {err}");
}
