//! The blend-vector conformance suite — `09` §4 **P0-22**, `10` §4.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §14] (the vectors), §11.3 (the tolerance
//! regime) and [`10-Testing-Strategy.md` §4] (the runner and the tolerance policy).
//!
//! `09` §4 Phase 0 **exit criterion 6**: *"`pnpm test:golden` runs the §14.6 blend
//! vectors against the scalar reference implementation and passes to ≤ 1e-6 absolute on
//! all 20 separable modes and 4 non-separable modes, including the five discriminating
//! asserts in `05` §14.1."* We assert at `10` §4.3's tighter `EPS_TABLE = 5e-7`, which
//! subsumes it.
//!
//! **Blend correctness is tested here and never through the UI** — CLAUDE.md §7 point 4
//! and ADR-018 rule 1.
//!
//! # What is bit-exact here, and what cannot be
//!
//! `10` §4.3, applied:
//!
//! * **Bit-exact, `assert_eq!` on `u32`** — the dissolve hash. `lowbias32` is integer
//!   arithmetic with wrapping multiplies; *"there is no float and no excuse."* Asserted
//!   in [`dissolve_hash_matches_the_table_bit_exactly`], which runs **before** any
//!   pixel is composited.
//! * **Bit-exact, decision-level** — Darker/Lighter Color's `Lum()` comparison winner
//!   and Hard Mix's threshold decision are *selections*, so the output must equal one of
//!   the two operands exactly, not merely approximate it. INV-C2's `(0,0,0,0)` likewise
//!   is an exact value produced without a division.
//! * **Not bit-exact, and not promised** — everything through `sqrt`, division or FMA
//!   contraction. Those carry `05` §11.3's `TOL_ABS` by op class when two
//!   implementations are compared, and `EPS_TABLE` when one side is the table, because
//!   `05` §14.6 prints six decimals.

use psyclone_testkit::blend::{
    BlendMode, Rgb, blend_channel, clamp01, divide, divide_source_guard_first, lowbias32, lum, sat,
    set_lum, set_sat, soft_light,
};
use psyclone_testkit::conformance::{
    BlendOracle, EPS_TABLE, ScalarRefOracle, TableOracle, run_matrix,
};
use psyclone_testkit::vectors::{BlendVectors, DivideZeroConvention};

fn vectors() -> BlendVectors {
    BlendVectors::load_default().unwrap_or_else(|e| panic!("{e}"))
}

/// The suite `09` §4 exit criterion 6 names, and `10` §4.2's `run_matrix` shape.
///
/// Two oracles exist today: the `Table` (`05` §14.6's JSON) and `ScalarRef` (P0-22's
/// transcription of `05` §2). `10` §4.2's `RustCpu`, `Wgsl` and `Glsl` join the same
/// matrix in Phase 1 without changing this test — their **absence is reported**, per
/// `10` §4.2's rule that a suite which silently degrades *"reports green while testing
/// half the product."*
#[test]
fn blend_modes_agree_across_all_implementations() {
    let v = vectors();
    let oracles: Vec<Box<dyn BlendOracle>> = vec![
        Box::new(TableOracle::new(v.clone())),
        Box::new(ScalarRefOracle),
    ];

    let report = run_matrix(&oracles, &v);

    let artifact = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../target/conformance/blend-matrix.json");
    if let Err(e) = report.write_artifact(&artifact) {
        eprintln!("could not write the conformance artefact: {e}");
    }

    println!(
        "05 §14.6: {} expectations loaded; {} comparisons across [{}]",
        v.expectation_count(),
        report.comparisons,
        report.oracles.join(", ")
    );
    println!(
        "oracles NOT present in this run (10 §4.1): RustCpu (Phase 1, with the CPU \
         compositor), Wgsl, Glsl (Phase 1, headless GPU)"
    );

    assert!(
        report.uncovered_modes.is_empty(),
        "modes with a B() that no oracle covers: {:?}",
        report.uncovered_modes
    );
    assert!(report.is_green(), "{}", report.render_failures());
}

/// `09` §4 exit criterion 6's shape check: 20 separable and the non-separable set, all
/// of them actually exercised rather than merely present.
#[test]
fn every_mode_in_the_fixture_is_a_mode_05_2_1_defines() {
    let v = vectors();
    assert_eq!(v.separable.rows.len(), 20, "05 §2.1's 20 separable B()s");
    assert_eq!(v.non_separable.rows.len(), 6, "05 §2.1's 6 non-separable");

    // Every mode 05 §2.1 gives a B() must appear exactly once across the two blocks.
    let mut covered: Vec<&str> = v
        .separable
        .rows
        .iter()
        .map(|r| r.mode.key())
        .chain(v.non_separable.rows.iter().map(|r| r.mode.key()))
        .collect();
    covered.sort_unstable();
    let mut expected: Vec<&str> = BlendMode::ALL_28
        .into_iter()
        .filter(|m| m.has_blend_function())
        .map(BlendMode::key)
        .collect();
    expected.sort_unstable();
    assert_eq!(covered, expected);
}

// ---------------------------------------------------------------------------
// 05 §14.1's discriminating asserts. `10` §4.3: "The discriminating asserts get named
// tests with the wrong answers in the message." Each message names the likely cause,
// because "a message that names the likely cause turns a two-hour session into a
// two-minute fix."
// ---------------------------------------------------------------------------

#[test]
fn color_dodge_uses_w3c_guard_ordering() {
    let got = ScalarRefOracle.separable(BlendMode::ColorDodge, &[(0.0, 1.0)])[0];
    assert!(
        (got - 0.0).abs() < EPS_TABLE,
        "ColorDodge(Cb=0, Cs=1) = {got}, expected 0.0 (W3C: backdrop guard first). \
         Got 1.0? You have PDF-2008 guard ordering — swap the guard branches (05 §2.3). \
         Got NaN? You are dividing by (1-Cs) without the guard."
    );
}

#[test]
fn color_burn_uses_w3c_guard_ordering() {
    let got = ScalarRefOracle.separable(BlendMode::ColorBurn, &[(1.0, 0.0)])[0];
    assert!(
        (got - 1.0).abs() < EPS_TABLE,
        "ColorBurn(Cb=1, Cs=0) = {got}, expected 1.0 (W3C: backdrop guard first, \
         'white stays white'). Got 0.0? You have PDF-2008 guard ordering (05 §2.3). \
         Got 1.0 - something? Check that min(1, …) is applied BEFORE the outer 1−."
    );
}

#[test]
fn hard_mix_is_the_direct_additive_threshold() {
    for (cb, cs, want) in [(0.0_f32, 1.0_f32, 1.0_f32), (0.5, 0.5, 1.0)] {
        let got = ScalarRefOracle.separable(BlendMode::HardMix, &[(cb, cs)])[0];
        assert!(
            (got - want).abs() < EPS_TABLE,
            "HardMix({cb}, {cs}) = {got}, expected {want}. Got 0.0 at (0,1)? You are \
             thresholding Vivid Light, whose Cb==0 dodge guard wins there — R3 measured \
             89 disagreeing pairs on the Cb+Cs≈1 diagonal. Use the direct additive \
             threshold (Cb + Cs >= 1) ? 1 : 0 (05 §2.4)."
        );
    }
}

#[test]
fn soft_light_is_the_w3c_cubic_not_any_of_the_three_lookalikes() {
    let v = vectors();
    let oracle = ScalarRefOracle;
    let tol = BlendMode::SoftLight.op_class().tol_abs();

    for case in &v.soft_light_variants {
        let got = oracle.separable(BlendMode::SoftLight, &[(case.cb, case.cs)])[0];
        assert!(
            (got - case.w3c).abs() < EPS_TABLE,
            "SoftLight({}, {}) = {got}, expected {} (05 §2.2 form A, the W3C/PDF cubic)",
            case.cb,
            case.cs,
            case.w3c
        );

        // 10 §4.5: "the match alone would pass a variant whose error happened to fall
        // under tolerance at this one point." Skip lookalikes that coincide with W3C
        // here — rows 3 and 5 of §14.3 deliberately do.
        for (variant, expected) in case.lookalikes() {
            if (expected - case.w3c).abs() <= tol {
                continue;
            }
            assert!(
                (got - expected).abs() > tol,
                "ScalarRef implements the {variant} Soft Light variant, not W3C: \
                 SoftLight({}, {}) = {got}, {variant} gives {expected}, W3C gives {}. \
                 See 05 §2.2 — use the cubic D(x), not sqrt.",
                case.cb,
                case.cs,
                case.w3c
            );
        }
    }

    // 05 §14.3: "the best single regression assert for this mode" — the C¹ junction.
    assert!(
        (soft_light(0.25, 1.0) - 0.5).abs() < EPS_TABLE,
        "SoftLight(0.25, 1.0) = {}, expected 0.5 — D(0.25) must equal 0.5 and D must be \
         C¹-continuous with sqrt there (05 §2.2).",
        soft_light(0.25, 1.0)
    );
}

/// `05` §14.1 / OQ-05-04: *"carry both expectations behind a flag."*
#[test]
fn divide_zero_zero_follows_the_selected_oq_05_04_convention() {
    let convention = DivideZeroConvention::from_env_checked().unwrap_or_else(|e| panic!("{e}"));
    let want = convention.expected_divide_zero_zero();
    let got = match convention {
        DivideZeroConvention::BackdropGuardFirst => divide(0.0, 0.0),
        DivideZeroConvention::SourceGuardFirst => divide_source_guard_first(0.0, 0.0),
    };
    assert!(
        (got - want).abs() < EPS_TABLE,
        "Divide(0,0) = {got} under {convention:?}, expected {want}. \
         05 §2.5 [UNVERIFIED] / OQ-05-04: Juckett says 1 (Cs-only guard), PhotoBlogStop \
         says 0. Psyclone guards Cb first. Set PSY_DIVIDE_ZERO=source-first to test the \
         other convention."
    );
    // The committed fixture encodes Psyclone's convention; the flag must not silently
    // change what the file says.
    let v = vectors();
    let row = v
        .separable
        .rows
        .iter()
        .find(|r| r.mode == BlendMode::Divide)
        .expect("fdiv row");
    let i = v
        .separable
        .pairs
        .iter()
        .position(|&p| p == (0.0, 0.0))
        .expect("(0,0) pair");
    assert_eq!(row.values[i], 0.0, "the fixture is backdrop-guard-first");
}

// ---------------------------------------------------------------------------
// Bit-exact tiers (10 §4.3).
// ---------------------------------------------------------------------------

/// `10` §4.4 `dissolve_hash_matches_table`, and `10` §4.3's *"there is no float and no
/// excuse"*. Runs before any pixel is composited — this file's ordering is alphabetical
/// within the binary, so the assertion is made explicit rather than assumed.
#[test]
fn dissolve_hash_matches_the_table_bit_exactly() {
    let v = vectors();
    assert!(
        !v.dissolve.lowbias32.is_empty() && !v.dissolve.threshold.is_empty(),
        "05 §14.6's dissolve block is missing — the hash must be verified before the \
         compositor exists"
    );
    for &(input, want) in &v.dissolve.lowbias32 {
        assert_eq!(
            lowbias32(input),
            want,
            "lowbias32({input}) — a mismatch is a porting error, not a precision issue \
             (10 §4.3). Check that every multiply is a wrapping_mul and that the shifts \
             are 16 / 15 / 16."
        );
    }
    for row in &v.dissolve.threshold {
        let mix = psyclone_testkit::blend::dissolve_mix(row.x, row.y, row.seed);
        assert_eq!(
            mix, row.mix,
            "mix({}, {}, {}) — x and y are reinterpreted bit-for-bit as u32 (05 §2.7), \
             not sign-extended through i64",
            row.x, row.y, row.seed
        );
        assert_eq!(lowbias32(mix), row.h, "lowbias32(mix) at {row:?}");
        let t = psyclone_testkit::blend::dissolve_threshold(row.x, row.y, row.seed);
        // `t` is exact by construction: 24 bits over 2²⁴. The only slack is the
        // fixture's own printed digits.
        assert!(
            (f64::from(t) - row.t).abs() < 5e-10,
            "t at {row:?} = {t}; the shift must take the HIGH 24 bits (h >> 8)"
        );
        assert!((0.0..1.0).contains(&t), "05 §2.7 requires t < 1.0; got {t}");
    }
}

/// `10` §4.3: Darker/Lighter Color's `Lum()` comparison winner and Hard Mix's threshold
/// decision are **integer/boolean outputs and must be bit-exact** — the result is a
/// *selection*, so it equals an operand exactly rather than approximately.
#[test]
fn whole_pixel_selections_are_exact_not_approximate() {
    let v = vectors();
    for row in &v.non_separable.rows {
        if !matches!(row.mode, BlendMode::DarkerColor | BlendMode::LighterColor) {
            continue;
        }
        for (k, got) in row.values.iter().enumerate() {
            let (cb, cs) = v.non_separable.triples[k];
            assert!(
                *got == cb || *got == cs,
                "{} at triple {k}: {got:?} is neither Cb {cb:?} nor Cs {cs:?}. \
                 05 §2.6: these modes select the entire RGB triple atomically and \
                 'no new colours are ever synthesized'.",
                row.mode.key()
            );
            let ours = ScalarRefOracle.non_separable(row.mode, &[(cb, cs)])[0];
            assert_eq!(ours, *got, "{} at triple {k}", row.mode.key());
        }
    }

    // Hard Mix's output alphabet is exactly {0, 1}.
    for (k, &pair) in v.separable.pairs.iter().enumerate() {
        let got = ScalarRefOracle.separable(BlendMode::HardMix, &[pair])[0];
        assert!(
            got == 0.0 || got == 1.0,
            "HardMix at pair {k} produced {got}"
        );
    }
}

/// INV-C2, exactly: `αo = 0 ⇒ (0,0,0,0)`, and the fixture carries the row that proves
/// it (`mul ` at `αb = αs = 0`).
#[test]
fn zero_output_alpha_is_exactly_transparent_black() {
    let v = vectors();
    let row = v
        .alpha_composite
        .iter()
        .find(|r| r.case.alpha_b == 0.0 && r.case.alpha_s == 0.0)
        .expect("05 §14.5's INV-C2 row");
    let got = ScalarRefOracle.alpha_composite(&[row.case])[0];
    assert_eq!(got.alpha, 0.0);
    assert_eq!(got.color, Rgb::splat(0.0));
    assert_eq!(got.premultiplied, Rgb::splat(0.0));
    assert!(
        got.color.to_array().iter().all(|v| v.is_finite()),
        "INV-C2: the result must be produced without a division by αo"
    );
}

/// INV-C1, the assert `05` §14.5 calls essential. Every `αb = 0, αs = 1` row in the
/// fixture must return `Cs`.
#[test]
fn a_blend_over_a_transparent_backdrop_degrades_to_normal() {
    let v = vectors();
    let rows: Vec<_> = v
        .alpha_composite
        .iter()
        .filter(|r| r.case.alpha_b == 0.0 && r.case.alpha_s == 1.0)
        .collect();
    assert!(!rows.is_empty(), "05 §14.5's INV-C1 rows are missing");
    for row in rows {
        let got = ScalarRefOracle.alpha_composite(&[row.case])[0];
        assert!(
            (got.color.r - row.case.cs.r).abs() < EPS_TABLE,
            "{}: Co over αb=0 is {}, expected Cs = {}. Any implementation returning 0 \
             has the blend/composite order wrong (05 §14.5).",
            row.case.mode.key(),
            got.color.r,
            row.case.cs.r
        );
    }
}

// ---------------------------------------------------------------------------
// 05 §2.8's helper asserts, carried in the fixture so a non-separable failure localises.
// ---------------------------------------------------------------------------

#[test]
fn the_non_separable_helpers_match_05_14_6() {
    let v = vectors();
    let close = |got: f32, want: f32, what: &str| {
        assert!(
            (got - want).abs() < EPS_TABLE,
            "{what}: {got} vs {want} (05 §2.8 / §14.6 helpers)"
        );
    };
    assert!(!v.helpers.lum.is_empty(), "helpers.Lum is missing");
    for &(c, want) in &v.helpers.lum {
        close(
            lum(c),
            want,
            "Lum — coefficients are 0.3/0.59/0.11, not Rec.709",
        );
    }
    for &(c, want) in &v.helpers.sat {
        close(sat(c), want, "Sat");
    }
    for &(c, l, want) in &v.helpers.set_lum {
        let got = set_lum(c, l);
        for (g, w) in got.to_array().into_iter().zip(want.to_array()) {
            close(g, w, "SetLum — check ClipColor's branch ORDER (05 §2.8)");
        }
        // INV-C5, on the fixture's own cases.
        close(lum(got), l, "INV-C5: Lum(SetLum(C, l)) == l");
    }
    for &(c, s, want) in &v.helpers.set_sat {
        let got = set_sat(c, s);
        for (g, w) in got.to_array().into_iter().zip(want.to_array()) {
            close(g, w, "SetSat — must permute, never sort in place (05 §2.8)");
        }
    }
}

/// `05` §14.4's `[UNVERIFIED]` Darker/Lighter Color weight discriminators, carried as
/// **xfail** exactly as the doc requires: *"They are carried as `xfail` until measured."*
///
/// The four 8-bit pairs give opposite answers under Rec.601 `Lum()` (ours) and Rec.709.
/// This test asserts only that they *do* discriminate — i.e. that the pairs are still
/// useful for the measurement OQ-05-05 names. It deliberately does **not** assert which
/// answer is right, because that is unknown.
#[test]
fn oq_05_05_discriminators_still_discriminate() {
    // 05 §14.4's four pairs, in 8-bit.
    let pairs = [
        ((196u32, 84u32, 20u32), (46u32, 130u32, 51u32)),
        ((126, 148, 10), (208, 79, 203)),
        ((105, 88, 145), (75, 102, 139)),
        ((205, 123, 59), (105, 156, 34)),
    ];
    let to_rgb =
        |(r, g, b): (u32, u32, u32)| Rgb::new(r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0);
    let rec709 = |c: Rgb| 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

    for (a, b) in pairs {
        let (cb, cs) = (to_rgb(a), to_rgb(b));
        let ours_picks_backdrop = lum(cb) <= lum(cs);
        let rec709_picks_backdrop = rec709(cb) <= rec709(cs);
        assert_ne!(
            ours_picks_backdrop, rec709_picks_backdrop,
            "05 §14.4 lists {a:?} vs {b:?} as giving OPPOSITE answers under Rec.601 \
             Lum() and Rec.709; here they agree, so the pair no longer settles \
             OQ-05-05. [UNVERIFIED] — which weights Photoshop uses is unmeasured."
        );
    }
}

/// `05` §14.6's own coverage, reported so a shrinking fixture is visible in CI output
/// and so the gaps `BlendVectors::load` documents are not forgotten.
#[test]
fn the_fixture_reports_its_own_coverage() {
    let v = vectors();
    println!(
        "05 §14.6 coverage: {} separable modes x {} pairs, {} non-separable x {} triples, \
         {} alpha rows, {} soft-light cases, {} lowbias32 pairs, {} threshold rows \
         = {} scalar expectations",
        v.separable.rows.len(),
        v.separable.pairs.len(),
        v.non_separable.rows.len(),
        v.non_separable.triples.len(),
        v.alpha_composite.len(),
        v.soft_light_variants.len(),
        v.dissolve.lowbias32.len(),
        v.dissolve.threshold.len(),
        v.expectation_count(),
    );
    // 05 §14.1 and §14.2 together print 16 (Cb, Cs) pairs; §14.6's JSON slice carries
    // 13. If a future regeneration closes that gap this assertion fails and the "Known
    // gaps" section of `BlendVectors::load` must be updated with it — which is the point.
    assert_eq!(
        v.separable.pairs.len(),
        13,
        "05 §14.6's slice carried 13 of §14.1+§14.2's 16 pairs when P0-22 landed"
    );
    assert_eq!(
        v.alpha_composite.len(),
        20,
        "05 §14.6's slice carried 20 of §14.5's 24 alpha rows when P0-22 landed"
    );
}

/// A guard on the guard: the clamp INV-C3 requires must actually be applied by the
/// public entry points, not merely by the individual formulas.
#[test]
fn inv_c3_clamps_inputs_before_every_guarded_comparison() {
    let over = 1.0_f32 + f32::EPSILON * 4.0;
    let under = -(f32::EPSILON * 4.0);
    assert_eq!(clamp01(over), 1.0);
    assert_eq!(clamp01(under), 0.0);
    for mode in BlendMode::ALL_28 {
        if !mode.has_blend_function() || !mode.is_separable() {
            continue;
        }
        for (cb, cs) in [(over, under), (under, over), (over, over), (under, under)] {
            let got = blend_channel(mode, cb, cs);
            assert!(
                got.is_finite() && (0.0..=1.0).contains(&got),
                "{} produced {got} from out-of-range inputs ({cb}, {cs}) — INV-C3",
                mode.key()
            );
        }
    }
}
