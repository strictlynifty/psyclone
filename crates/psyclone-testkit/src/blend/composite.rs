//! `05` §1.3 — the general compositing equation, in all three of the forms `05`
//! reproduces, plus `05` §3's opacity rule.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §1.3], described there as *"the single most
//! important block of math in the project"*, and §1.5's invariants INV-C1…INV-C3.
//!
//! The three forms are **algebraically identical**. All three are implemented because
//! they are not *numerically* identical and because a bug that flips the blend and
//! composite steps shows up as a disagreement between them long before it shows up as a
//! wrong pixel. [`composite_w3c_two_step`], [`composite_premultiplied`] and
//! [`composite_straight`] are cross-checked against one another in this module's tests
//! and by a `proptest` property.
//!
//! # The property implementers miss most often
//!
//! ISO 32000-1, quoted in `05` §1.3: *"An alpha value of αs = 0.0 or αb = 0.0 results in
//! no blend mode effect."* Hence:
//!
//! > **INV-C1 — a blend mode over a transparent backdrop degrades to Normal.** Multiply
//! > against nothing is not black. `Multiply, Cb=0.8, Cs=0.4, αb=0, αs=1 → Co = 0.4`,
//! > not `0`.
//!
//! It falls out of the equation rather than being special-cased: the `αs·αb·B` term is
//! annihilated when `αb = 0`, and the blend function *appears in the overlap term and
//! nowhere else*.

use super::{BlendMode, Rgb, blend_rgb, clamp01};

/// One compositing problem: a mode, a backdrop and a source, each with straight colour
/// and alpha.
///
/// `05` §1.2's terms: `Cb`/`αb` is *"the accumulated result of everything already
/// composited beneath the current element"*; `Cs`/`αs` is the element's own colour and
/// its **total** effective alpha after the full alpha chain of `05` §6.1.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct AlphaCase {
    /// The blend mode. Must have a `B` — see [`BlendMode::has_blend_function`].
    pub mode: BlendMode,
    /// Backdrop colour `Cb`, straight.
    pub cb: Rgb,
    /// Source colour `Cs`, straight.
    pub cs: Rgb,
    /// Backdrop alpha `αb`.
    pub alpha_b: f32,
    /// Source alpha `αs`, **total** per `05` §6.1.
    pub alpha_s: f32,
}

/// The result of compositing one pixel, in both alpha forms.
///
/// ADR-010 keeps the CPU/PSD model **straight** and the GPU **premultiplied**, so a
/// conformance oracle has to speak both. `05` §14.5's table reports exactly these three
/// columns: `Co`, `αo`, `co`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CompositeOut {
    /// `Co` — the straight (non-premultiplied) result colour.
    ///
    /// INV-C2: when `αo = 0` this is `(0,0,0)`, produced without a division. ISO
    /// 32000-1 §11.3.6 NOTE 1: *"If αr is zero, the result colour is undefined."*
    pub color: Rgb,
    /// `αo = αs + αb·(1 − αs)`.
    pub alpha: f32,
    /// `co = Co · αo` — the premultiplied result colour, which is what a GPU render
    /// target actually stores.
    pub premultiplied: Rgb,
}

impl CompositeOut {
    /// INV-C2's answer: `(0,0,0,0)`, never a division.
    #[must_use]
    pub const fn transparent() -> Self {
        Self {
            color: Rgb::splat(0.0),
            alpha: 0.0,
            premultiplied: Rgb::splat(0.0),
        }
    }
}

/// `αo = αs + αb·(1 − αs)` — `05` §1.3. Union of the two coverages.
#[must_use]
#[inline]
pub fn output_alpha(alpha_b: f32, alpha_s: f32) -> f32 {
    alpha_s + alpha_b * (1.0 - alpha_s)
}

/// **Form 1 — the W3C two-step**, `05` §1.3 (W3C Compositing L1 §10, §5.1).
///
/// ```text
/// Blend:      Cr = (1 − αb) × Cs + αb × B(Cb, Cs)
/// Composite:  co = αs × Cr + αb × Cb × (1 − αs)
///             αo = αs + αb × (1 − αs)
/// ```
///
/// Returns the **premultiplied** `co` and `αo`, which is what the second line computes.
/// Note the "mix" step is modulated by *backdrop* alpha — that is the whole of INV-C1.
#[must_use]
pub fn composite_w3c_two_step(case: &AlphaCase) -> (Rgb, f32) {
    let (cb, cs) = (case.cb.clamped(), case.cs.clamped());
    let (ab, a_s) = (clamp01(case.alpha_b), clamp01(case.alpha_s));

    let b = blend_rgb(case.mode, cb, cs);
    // Cr = (1 − αb)·Cs + αb·B(Cb, Cs)
    let cr = cs.zip(b, |s, bb| (1.0 - ab) * s + ab * bb);
    // co = αs·Cr + αb·Cb·(1 − αs)
    let co = cr.zip(cb, |r, bb| a_s * r + ab * bb * (1.0 - a_s));
    (co, output_alpha(ab, a_s))
}

/// **Form 2 — the fully expanded premultiplied form**, `05` §1.3 (ISO 32000-1 §11.3.6
/// NOTE 2).
///
/// ```text
/// αo × Co = (1 − αs)·αb·Cb  +  (1 − αb)·αs·Cs  +  αs·αb·B(Cb, Cs)
/// αo      = αs + αb·(1 − αs)
/// ```
///
/// `05` §1.3: the three terms read as **backdrop-only region**, **source-only region**
/// and **overlap region** — *"and the blend function appears in the overlap term and
/// nowhere else."*
///
/// Returns `(co, αo)` where `co` is premultiplied. No division occurs, so this form has
/// no singularity at all.
#[must_use]
pub fn composite_premultiplied(case: &AlphaCase) -> (Rgb, f32) {
    let (cb, cs) = (case.cb.clamped(), case.cs.clamped());
    let (ab, a_s) = (clamp01(case.alpha_b), clamp01(case.alpha_s));

    let b = blend_rgb(case.mode, cb, cs);
    let co = Rgb::new(
        premul_channel(cb.r, cs.r, b.r, ab, a_s),
        premul_channel(cb.g, cs.g, b.g, ab, a_s),
        premul_channel(cb.b, cs.b, b.b, ab, a_s),
    );
    (co, output_alpha(ab, a_s))
}

#[inline]
fn premul_channel(cb: f32, cs: f32, b: f32, ab: f32, a_s: f32) -> f32 {
    (1.0 - a_s) * ab * cb + (1.0 - ab) * a_s * cs + a_s * ab * b
}

/// **Form 3 — the straight-alpha form**, `05` §1.3 (ISO 32000-1 §11.3.3).
///
/// ```text
/// Cr = (1 − αs/αr)·Cb  +  (αs/αr)·[ (1 − αb)·Cs + αb·B(Cb, Cs) ]
/// ```
///
/// This is the form that divides, so it is the form INV-C2 is about: when `αo = 0` the
/// result is `(0,0,0,0)` and **no division is performed**, not `0/0` clamped afterwards.
#[must_use]
pub fn composite_straight_form(case: &AlphaCase) -> CompositeOut {
    let (cb, cs) = (case.cb.clamped(), case.cs.clamped());
    let (ab, a_s) = (clamp01(case.alpha_b), clamp01(case.alpha_s));
    let ao = output_alpha(ab, a_s);
    if ao <= 0.0 {
        return CompositeOut::transparent();
    }

    let b = blend_rgb(case.mode, cb, cs);
    let k = a_s / ao;
    let color = Rgb::new(
        (1.0 - k) * cb.r + k * ((1.0 - ab) * cs.r + ab * b.r),
        (1.0 - k) * cb.g + k * ((1.0 - ab) * cs.g + ab * b.g),
        (1.0 - k) * cb.b + k * ((1.0 - ab) * cs.b + ab * b.b),
    );
    CompositeOut {
        color,
        alpha: ao,
        premultiplied: color.map(|v| v * ao),
    }
}

/// The canonical entry point: composite one pixel and report both alpha forms.
///
/// Computes the premultiplied form (which never divides) and un-premultiplies once,
/// guarded by INV-C2. This is the shape `05` §14.5's table is written in —
/// `Co = [(1−αs)·αb·Cb + (1−αb)·αs·Cs + αs·αb·B] / αo`.
#[must_use]
pub fn composite_straight(case: &AlphaCase) -> CompositeOut {
    let (premultiplied, alpha) = composite_premultiplied(case);
    if alpha <= 0.0 {
        // INV-C2. ISO 32000-1 §11.3.6 NOTE 1: "If αr is zero, the result colour is
        // undefined." Guard it, never divide by it, and emit (0,0,0,0).
        return CompositeOut::transparent();
    }
    CompositeOut {
        color: premultiplied.map(|v| v / alpha),
        alpha,
        premultiplied,
    }
}

/// `05` §3 — Layer Opacity, and Fill Opacity for the 19 non-special modes.
///
/// > | Opacity, all 27 modes | `αs ← αs × opacity`, per §1.3. Exact. |
/// > | Fill, the 19 non-special modes | Identical to Opacity: `αs ← αs × fill`. Exact. |
///
/// `04` §4.2 stores both as `u8` in `0..255`; `05` §1.2: *"the compositor's first act is
/// `o = opacity / 255`, and no rounding happens again until final output."*
///
/// > **[UNVERIFIED] — the Special 8.** For Color Burn, Linear Burn, Color Dodge, Linear
/// > Dodge, Vivid Light, Linear Light, Hard Mix and Difference, Fill *modulates the
/// > blend function's input* rather than crossfading the output, and `05` §3 records
/// > that **Adobe publishes no formula and R3 explicitly forbids inventing one**. Until
/// > a measured per-mode calibration LUT exists, `05` §3's normative fallback is
/// > `B_fill(Cb, Cs, f) = B(Cb, Cs)` with `αs ← αs × f` — i.e. exactly this function —
/// > *"and the divergence is documented in release notes rather than hidden."*
/// > Registered as **OQ-05-08**. Use [`BlendMode::is_fill_special`] to detect the set.
#[must_use]
pub fn apply_opacity(alpha_s: f32, opacity: f32) -> f32 {
    clamp01(alpha_s) * clamp01(opacity)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn case(mode: BlendMode, cb: f32, cs: f32, ab: f32, a_s: f32) -> AlphaCase {
        AlphaCase {
            mode,
            cb: Rgb::splat(cb),
            cs: Rgb::splat(cs),
            alpha_b: ab,
            alpha_s: a_s,
        }
    }

    /// INV-C1, the assert `05` §14.5 calls essential: *"Multiply over a fully
    /// transparent backdrop returns `Cs = 0.4`, not black. Any implementation returning
    /// 0 has the blend/composite order wrong."*
    #[test]
    fn blend_over_a_transparent_backdrop_degrades_to_normal_inv_c1() {
        for mode in BlendMode::ALL_28 {
            if !mode.has_blend_function() {
                continue;
            }
            let out = composite_straight(&case(mode, 0.8, 0.4, 0.0, 1.0));
            assert!(
                (out.color.r - 0.4).abs() < 1e-6,
                "{}: Co over αb=0 was {}, expected Cs = 0.4",
                mode.key(),
                out.color.r
            );
            assert!((out.alpha - 1.0).abs() < 1e-6);
        }
    }

    /// INV-C2: `αo = 0 ⇒ output is (0,0,0,0)`, never a division.
    #[test]
    fn zero_output_alpha_is_transparent_black_with_no_division_inv_c2() {
        for mode in BlendMode::ALL_28 {
            if !mode.has_blend_function() {
                continue;
            }
            let out = composite_straight(&case(mode, 0.8, 0.4, 0.0, 0.0));
            assert_eq!(out, CompositeOut::transparent(), "{}", mode.key());
            let alt = composite_straight_form(&case(mode, 0.8, 0.4, 0.0, 0.0));
            assert_eq!(alt, CompositeOut::transparent(), "{}", mode.key());
        }
    }

    /// `05` §1.3: *"All three are algebraically identical."* Assert it, on a lattice
    /// over every mode. The `proptest` version is in `tests/prop_blend.rs`.
    #[test]
    fn all_three_forms_of_the_compositing_equation_agree() {
        let steps = [0.0_f32, 0.2, 0.5, 0.8, 1.0];
        for mode in BlendMode::ALL_28 {
            if !mode.has_blend_function() {
                continue;
            }
            for &cb in &steps {
                for &cs in &steps {
                    for &ab in &steps {
                        for &a_s in &steps {
                            let c = case(mode, cb, cs, ab, a_s);
                            let (p1, a1) = composite_w3c_two_step(&c);
                            let (p2, a2) = composite_premultiplied(&c);
                            let s3 = composite_straight_form(&c);
                            let s4 = composite_straight(&c);
                            assert!((a1 - a2).abs() < 1e-6);
                            let tol = mode.op_class().tol_abs();
                            for (x, y) in p1.to_array().into_iter().zip(p2.to_array()) {
                                assert!(
                                    (x - y).abs() <= tol,
                                    "{}: W3C two-step {x} vs expanded {y} \
                                     at ({cb},{cs},{ab},{a_s})",
                                    mode.key()
                                );
                            }
                            for (x, y) in s3.color.to_array().into_iter().zip(s4.color.to_array()) {
                                assert!(
                                    (x - y).abs() <= tol,
                                    "{}: straight form {x} vs un-premultiplied {y} \
                                     at ({cb},{cs},{ab},{a_s})",
                                    mode.key()
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    /// `05` §3: opacity is exact for all 27 modes; the Special 8 divergence is in the
    /// blend *input*, which we deliberately do not model (OQ-05-08).
    #[test]
    fn opacity_scales_source_alpha() {
        assert!((apply_opacity(1.0, 0.4) - 0.4).abs() < 1e-7);
        assert!((apply_opacity(0.5, 0.5) - 0.25).abs() < 1e-7);
        // 04 §4.2's u8 storage: the compositor's first act is `o = opacity / 255`.
        assert!((apply_opacity(1.0, 255.0 / 255.0) - 1.0).abs() < 1e-7);
        assert_eq!(apply_opacity(1.0, 0.0), 0.0);
    }
}
