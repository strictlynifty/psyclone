//! Property tests over the `05` §2 scalar reference implementation.
//!
//! Spec: [`10-Testing-Strategy.md` §3.2]'s property table — **P-6**, **P-7**, **P-8**
//! and **P-12** are the four this crate can defend today; P-4, P-5 and P-9 need the
//! tile store and the compositor and land with them.
//!
//! ADR-018 picks `proptest`. `10` §3.2: property tests are *"the only economical way to
//! cover a state space of size `commands^length`"*, and a blend function's state space
//! is `[0,1]⁴` per mode — a lattice samples it, a property covers it.
//!
//! `10` §12.3 rule 2: **no unseeded RNG.** `proptest` prints its seed on failure and
//! persists it to `proptest-regressions/`, which is what makes a property failure
//! reproducible rather than folklore.

use proptest::prelude::*;

use psyclone_testkit::blend::{
    AlphaCase, BlendMode, Rgb, blend_channel, blend_rgb, composite_premultiplied,
    composite_straight, composite_straight_form, composite_w3c_two_step, dissolve_threshold, lum,
    output_alpha, set_lum,
};

/// A channel value in `[0,1]`, including both endpoints — the guards live there.
fn arb_chan() -> impl Strategy<Value = f32> {
    prop_oneof![
        1 => Just(0.0_f32),
        1 => Just(1.0_f32),
        1 => Just(0.5_f32),
        7 => 0.0_f32..=1.0_f32,
    ]
}

fn arb_rgb() -> impl Strategy<Value = Rgb> {
    (arb_chan(), arb_chan(), arb_chan()).prop_map(|(r, g, b)| Rgb::new(r, g, b))
}

/// Every mode that has a `B()` — `05` §2.1's 26 (28 minus `pass` and `diss`).
fn arb_mode() -> impl Strategy<Value = BlendMode> {
    modes_where(|m| m.has_blend_function())
}

/// The 20 separable blend functions.
fn arb_separable_mode() -> impl Strategy<Value = BlendMode> {
    modes_where(|m| m.has_blend_function() && m.is_separable())
}

/// A uniform strategy over a *filtered* mode set. Filtering the set rather than
/// `prop_assume!`-ing inside the body matters: `10` §12.3 wants deterministic,
/// non-degenerate runs, and an assume that rejects 6 of 26 draws aborts the test with
/// "too many global rejects" as soon as the case count is raised.
fn modes_where(pred: fn(&BlendMode) -> bool) -> impl Strategy<Value = BlendMode> {
    let modes: Vec<BlendMode> = BlendMode::ALL_28.into_iter().filter(pred).collect();
    (0..modes.len()).prop_map(move |i| modes[i])
}

fn arb_case() -> impl Strategy<Value = AlphaCase> {
    (arb_mode(), arb_rgb(), arb_rgb(), arb_chan(), arb_chan()).prop_map(
        |(mode, cb, cs, alpha_b, alpha_s)| AlphaCase {
            mode,
            cb,
            cs,
            alpha_b,
            alpha_s,
        },
    )
}

/// `10` §12.3 rule 2: *"`proptest` seeds persist to `regressions/`."* Integration tests
/// have no `lib.rs`/`main.rs` for proptest's default source-relative persistence to find,
/// so the path is given explicitly and the file is meant to be committed when a
/// property ever fails.
fn config() -> ProptestConfig {
    ProptestConfig {
        cases: 2048,
        failure_persistence: Some(Box::new(
            proptest::test_runner::FileFailurePersistence::Direct(concat!(
                env!("CARGO_MANIFEST_DIR"),
                "/tests/proptest-regressions/prop_blend.txt"
            )),
        )),
        ..ProptestConfig::default()
    }
}

proptest! {
    #![proptest_config(config())]

    /// `10` §3.2 **P-7**, first half: *"`α ∈ [0,1]` and every channel ∈ `[0,1]` after
    /// any blend at any alpha pair."* `05` §13.4 requires the clamp; INV-C3 requires it
    /// on the way in as well as on the way out.
    #[test]
    fn p7_output_alpha_and_every_channel_stay_in_the_unit_interval(case in arb_case()) {
        let out = composite_straight(&case);
        prop_assert!((0.0..=1.0).contains(&out.alpha), "αo = {}", out.alpha);
        for v in out.color.to_array() {
            prop_assert!(v.is_finite(), "Co channel was {v}");
            prop_assert!((-1e-6..=1.0 + 1e-6).contains(&v), "Co channel was {v}");
        }
        for v in out.premultiplied.to_array() {
            prop_assert!(v.is_finite(), "co channel was {v}");
            prop_assert!((-1e-6..=1.0 + 1e-6).contains(&v), "co channel was {v}");
        }
    }

    /// `10` §3.2 **P-7**, second half, and INV-C2: `αb = αs = 0` → exactly `(0,0,0,0)`
    /// **with no division**.
    #[test]
    fn p7_zero_alphas_give_exactly_transparent_black(
        mode in arb_mode(), cb in arb_rgb(), cs in arb_rgb()
    ) {
        let case = AlphaCase { mode, cb, cs, alpha_b: 0.0, alpha_s: 0.0 };
        let out = composite_straight(&case);
        prop_assert_eq!(out.alpha, 0.0);
        prop_assert_eq!(out.color, Rgb::splat(0.0));
        prop_assert_eq!(out.premultiplied, Rgb::splat(0.0));
    }

    /// **INV-C1** — a blend mode over a transparent backdrop degrades to Normal.
    /// `05` §14.5: *"Multiply against nothing is not black."*
    ///
    /// Stated more strongly than `05` §14.5's single row: for **every** mode, at
    /// **every** colour, `αs = 0` leaves the backdrop untouched and `αb = 0` returns the
    /// source.
    #[test]
    fn inv_c1_transparent_source_leaves_the_backdrop_and_transparent_backdrop_returns_the_source(
        mode in arb_mode(), cb in arb_rgb(), cs in arb_rgb(), ab in arb_chan(), a_s in arb_chan()
    ) {
        // αs = 0 → the backdrop is unchanged, in colour and in alpha.
        let no_source = AlphaCase { mode, cb, cs, alpha_b: ab, alpha_s: 0.0 };
        let out = composite_straight(&no_source);
        prop_assert!((out.alpha - ab).abs() <= 1e-6, "αo = {} with αs = 0", out.alpha);
        if ab > 1e-4 {
            for (got, want) in out.color.to_array().into_iter().zip(cb.clamped().to_array()) {
                prop_assert!((got - want).abs() <= 1e-5, "Co = {got}, backdrop = {want}");
            }
        }

        // αb = 0 → the result is the source, whatever B() would have said.
        let no_backdrop = AlphaCase { mode, cb, cs, alpha_b: 0.0, alpha_s: a_s };
        let out = composite_straight(&no_backdrop);
        prop_assert!((out.alpha - a_s).abs() <= 1e-6);
        if a_s > 1e-4 {
            for (got, want) in out.color.to_array().into_iter().zip(cs.clamped().to_array()) {
                prop_assert!(
                    (got - want).abs() <= 1e-5,
                    "{}: Co = {got} over a transparent backdrop, expected Cs = {want}",
                    mode.key()
                );
            }
        }
    }

    /// `Normal` with `αs = 1` returns the source exactly, at any backdrop and any `αb`.
    #[test]
    fn normal_at_full_source_alpha_returns_the_source(
        cb in arb_rgb(), cs in arb_rgb(), ab in arb_chan()
    ) {
        let out = composite_straight(&AlphaCase {
            mode: BlendMode::Normal, cb, cs, alpha_b: ab, alpha_s: 1.0,
        });
        prop_assert_eq!(out.alpha, 1.0);
        for (got, want) in out.color.to_array().into_iter().zip(cs.clamped().to_array()) {
            prop_assert!((got - want).abs() <= 1e-6, "Co = {got}, Cs = {want}");
        }
    }

    /// `05` §1.3: *"All three are algebraically identical."*
    ///
    /// The premultiplied form (ISO §11.3.6 NOTE 2), the W3C two-step and the straight
    /// form (ISO §11.3.3) must agree within the mode's own `05` §11.3 `TOL_ABS`. They
    /// are *not* bit-identical — the straight form divides by `αo` and the other two do
    /// not — which is exactly why the bound is `TOL_ABS` and not zero.
    #[test]
    fn the_premultiplied_and_straight_forms_agree(case in arb_case()) {
        let (p_expanded, a_expanded) = composite_premultiplied(&case);
        let (p_two_step, a_two_step) = composite_w3c_two_step(&case);
        let straight = composite_straight_form(&case);
        let un_premul = composite_straight(&case);

        prop_assert!((a_expanded - a_two_step).abs() <= 1e-6);
        prop_assert!((a_expanded - straight.alpha).abs() <= 1e-6);
        prop_assert_eq!(a_expanded, output_alpha(case.alpha_b.clamp(0.0, 1.0),
                                                 case.alpha_s.clamp(0.0, 1.0)));

        let tol = case.mode.op_class().tol_abs();
        for (x, y) in p_expanded.to_array().into_iter().zip(p_two_step.to_array()) {
            prop_assert!((x - y).abs() <= tol, "expanded {x} vs two-step {y}");
        }
        // Un-premultiplying amplifies by 1/αo, so the straight comparison is only
        // meaningful away from the INV-C2 singularity.
        if straight.alpha > 1e-3 {
            for (x, y) in straight.color.to_array().into_iter().zip(un_premul.color.to_array()) {
                prop_assert!(
                    (x - y).abs() <= tol / straight.alpha,
                    "straight form {x} vs un-premultiplied {y} at αo = {}",
                    straight.alpha
                );
            }
        }
    }

    /// `10` §3.2 **P-6**: *"`Darken(x,x) = Lighten(x,x) = Normal(x,x) = x`;
    /// `Difference(x,x) = Subtract(x,x) = 0`"* — cheap, and catches sign and
    /// operand-order slips instantly.
    #[test]
    fn p6_idempotence_and_annihilation_on_equal_operands(x in arb_chan()) {
        for mode in [BlendMode::Darken, BlendMode::Lighten, BlendMode::Normal] {
            prop_assert_eq!(blend_channel(mode, x, x), x, "{} at ({}, {})", mode.key(), x, x);
        }
        for mode in [BlendMode::Difference, BlendMode::Subtract] {
            prop_assert_eq!(blend_channel(mode, x, x), 0.0, "{}", mode.key());
        }
    }

    /// `10` §3.2 **P-8** and **INV-C5**: `Lum()` of the non-separable results is exact.
    ///
    /// `05` §2.8: *"after `ClipColor`, `Lum(result) == l` still holds, because the clip
    /// is a scaling toward the neutral axis about `L`, which preserves `Lum`."*
    /// `05` §14.4 notes the `ClipColor` `x > 1` branch is where this breaks.
    #[test]
    fn p8_set_lum_is_luminance_exact(c in arb_rgb(), l in arb_chan()) {
        let got = lum(set_lum(c, l));
        prop_assert!(
            (got - l).abs() <= BlendMode::Luminosity.op_class().tol_abs(),
            "INV-C5: Lum(SetLum({c:?}, {l})) = {got}"
        );
    }

    /// INV-C5 through the modes that must uphold it. `05` §14.4 tabulates `Lum(result)`
    /// *"because INV-C5 requires it to be exact"*.
    #[test]
    fn p8_the_component_modes_preserve_the_luminance_05_says_they_must(
        cb in arb_rgb(), cs in arb_rgb()
    ) {
        let tol = BlendMode::Luminosity.op_class().tol_abs();
        // Hue, Saturation and Color all end in SetLum(·, Lum(Cb)).
        for mode in [BlendMode::Hue, BlendMode::Saturation, BlendMode::Color] {
            let got = lum(blend_rgb(mode, cb, cs));
            prop_assert!(
                (got - lum(cb.clamped())).abs() <= tol,
                "{}: Lum(B) = {got}, Lum(Cb) = {}", mode.key(), lum(cb.clamped())
            );
        }
        // Luminosity ends in SetLum(Cb, Lum(Cs)) — it takes the SOURCE's luminance.
        let got = lum(blend_rgb(BlendMode::Luminosity, cb, cs));
        prop_assert!(
            (got - lum(cs.clamped())).abs() <= tol,
            "lum : Lum(B) = {got}, Lum(Cs) = {}", lum(cs.clamped())
        );
    }

    /// `05` §2.6: Darker/Lighter Color *"select the entire RGB triple atomically, so the
    /// result always equals either `Cb` or `Cs` exactly and no new colours are ever
    /// synthesized"*. `10` §4.3 files this under **must be bit-exact**.
    #[test]
    fn whole_pixel_selectors_never_synthesize_a_colour(cb in arb_rgb(), cs in arb_rgb()) {
        let (b, s) = (cb.clamped(), cs.clamped());
        for mode in [BlendMode::DarkerColor, BlendMode::LighterColor] {
            let got = blend_rgb(mode, cb, cs);
            prop_assert!(got == b || got == s, "{}: {got:?}", mode.key());
        }
        if b != s {
            let d = blend_rgb(BlendMode::DarkerColor, cb, cs);
            let l = blend_rgb(BlendMode::LighterColor, cb, cs);
            // 05 §2.6: `<=` / `>` makes the pair complementary.
            prop_assert_ne!(d == b, l == b, "not complementary");
        }
    }

    /// Every separable `B()` maps `[0,1]² → [0,1]` and is finite. This is the property
    /// that would have caught an unguarded `Cb / (1 − Cs)`.
    #[test]
    fn every_separable_blend_function_is_a_total_map_of_the_unit_square(
        mode in arb_separable_mode(), cb in arb_chan(), cs in arb_chan()
    ) {
        let got = blend_channel(mode, cb, cs);
        prop_assert!(got.is_finite(), "{} produced {got}", mode.key());
        prop_assert!((0.0..=1.0).contains(&got), "{} produced {got}", mode.key());
    }

    /// `10` §3.2 **P-12**: *"the dissolve threshold is a pure function of `(x,y,seed)`
    /// and never returns `t ≥ 1.0`."*
    #[test]
    fn p12_dissolve_threshold_is_pure_and_below_one(
        x in any::<i32>(), y in any::<i32>(), seed in 1_u32..=u32::MAX
    ) {
        let t = dissolve_threshold(x, y, seed);
        prop_assert!((0.0..1.0).contains(&t), "t({x},{y},{seed}) = {t}");
        prop_assert_eq!(t, dissolve_threshold(x, y, seed), "not a pure function");
    }
}
