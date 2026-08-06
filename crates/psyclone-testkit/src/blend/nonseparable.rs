//! `05` §2.8 — the non-separable four, plus §2.6's two whole-pixel selectors.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §2.8], which reproduces ISO 32000-1:2008
//! §11.3.5 Table 137 and Adobe's 2006 Addendum **verbatim** (W3C §10.2 is
//! character-identical), and §2.6 for Darker/Lighter Color.
//!
//! The four helpers below (`Lum`, `ClipColor`, `SetLum`, `Sat`, `SetSat`) are the whole
//! of the algorithm; Hue, Saturation, Color and Luminosity are one line each on top of
//! them.

use super::{EPS, Rgb};

/// `05` §2.8 — `Lum(C) = 0.3 × C_red + 0.59 × C_green + 0.11 × C_blue`.
///
/// **The coefficients are Adobe's own**, published in the Addendum and ISO 32000-1.
/// They are a rounded NTSC/Rec.601 luma — **not** Rec.709 and **not** the sRGB
/// relative-luminance coefficients. Critically, `05` §2.8 notes they are applied to the
/// **gamma-encoded** channel values (Spine C8 / A2, `05` §7), so this is *luma*, not
/// luminance, despite the spec calling the function `Lum`.
///
/// `05` §2.8: *"Most non-Photoshop editors implement these four modes on HSV or HSL and
/// therefore do not match Photoshop."*
#[must_use]
pub fn lum(c: Rgb) -> f32 {
    0.3 * c.r + 0.59 * c.g + 0.11 * c.b
}

/// `05` §2.8 — `ClipColor(C)`, transcribed.
///
/// ```text
/// ClipColor(C)
///     L = Lum(C)
///     n = min(C_red, C_green, C_blue)
///     x = max(C_red, C_green, C_blue)
///     if n < 0.0
///         C_channel = L + (((C_channel − L) × L) / (L − n))
///     if x > 1.0
///         C_channel = L + (((C_channel − L) × (1 − L)) / (x − L))
///     return C
/// ```
///
/// Three traps from §2.8's implementation notes, all honoured here:
///
/// 1. **Order matters.** The `n < 0` fixup runs first, then `x > 1` is re-tested on the
///    **already-modified** `C`, using the `L` and `x` captured **before** the first
///    branch. Do not compute both corrections from the original values, and do not
///    recompute `x`.
/// 2. **Both branches can fire**, for a high-chroma colour pushed to an extreme
///    luminance.
/// 3. **Division by zero is provably impossible given exact arithmetic** — `L − n = 0`
///    requires all channels equal to `L`, but then `n < 0` implies `L < 0`, impossible
///    for `l ∈ [0,1]`; likewise `x − L = 0` contradicts `x > 1`. §2.8 nevertheless
///    requires the guard, *"because an `l` of `1.0 + 1 ulp` from a filtered texture
///    breaks the proof."*
#[must_use]
pub fn clip_color(c: Rgb) -> Rgb {
    let l = lum(c);
    let n = c.min_channel();
    let x = c.max_channel();
    let mut c = c;

    if n < 0.0 {
        let den = (l - n).max(EPS);
        c = c.map(|v| l + ((v - l) * l) / den);
    }
    // `x` is deliberately the value captured on entry, and is NOT recomputed from the
    // triple the first branch may just have rewritten (§2.8's third implementation
    // note).
    if x > 1.0 {
        let den = (x - l).max(EPS);
        c = c.map(|v| l + ((v - l) * (1.0 - l)) / den);
    }
    c
}

/// `05` §2.8 — `SetLum(C, l)`: shift every channel by `l − Lum(C)`, then clip.
///
/// ```text
/// SetLum(C, l)
///     d = l − Lum(C)
///     C_channel = C_channel + d
///     return ClipColor(C)
/// ```
///
/// **`SetLum` is luminance-exact**: after [`clip_color`], `Lum(result) == l` still
/// holds, because the clip is a scaling toward the neutral axis *about `L`*, which
/// preserves `Lum`. That is INV-C5, and it is why Luminosity is idempotent in
/// luminance.
#[must_use]
pub fn set_lum(c: Rgb, l: f32) -> Rgb {
    let d = l - lum(c);
    clip_color(c.map(|v| v + d))
}

/// `05` §2.8 — `Sat(C) = max(C_red, C_green, C_blue) − min(C_red, C_green, C_blue)`.
#[must_use]
pub fn sat(c: Rgb) -> f32 {
    c.max_channel() - c.min_channel()
}

/// `05` §2.8 — `SetSat(C, s)`, in the **branch-free form §2.8 sanctions**.
///
/// ```text
/// SetSat(C, s):  mn = min(C); mx = max(C)
///                if mx <= mn: return (0,0,0)
///                return (C − mn) × (s / (mx − mn))
/// ```
///
/// `05` §2.8's proof by inspection: the min channel maps to `0`; the max channel maps
/// to `(mx−mn)·s/(mx−mn) = s`; the mid channel maps to `(mid−mn)·s/(mx−mn)` — exactly
/// the three assignments of the ISO pseudocode. It is also **tie-independent**, so it
/// sidesteps the spec's "which of two equal channels is `mid`" ambiguity, and it needs
/// no permutation at all.
///
/// §2.8: *"Verified against the spec form over 200 000 random inputs plus forced-tie
/// cases; maximum deviation `2.2 × 10⁻¹⁶`."*
///
/// The spec's own permuting form is implemented alongside as [`set_sat_spec_form`], so
/// the equivalence is a test rather than a claim. **`SetSat` must permute, not sort in
/// place** — §2.8's first implementation note — and a naive `sort()` loses channel
/// identity and produces wrong hues.
#[must_use]
pub fn set_sat(c: Rgb, s: f32) -> Rgb {
    let mn = c.min_channel();
    let mx = c.max_channel();
    if mx <= mn {
        return Rgb::splat(0.0);
    }
    let k = s / (mx - mn);
    c.map(|v| (v - mn) * k)
}

/// `05` §2.8's `SetSat` **exactly as ISO 32000-1 Table 137 writes it** — by permutation,
/// with min/mid/max identified **on entry** and written back to their original channel
/// positions.
///
/// ```text
/// SetSat(C, s)
///     if C_max > C_min
///         C_mid = (((C_mid − C_min) × s) / (C_max − C_min))
///         C_max = s
///     else
///         C_mid = C_max = 0.0
///     C_min = 0.0
///     return C
/// ```
///
/// Kept so the branch-free [`set_sat`] we actually use is checked against the spec form
/// rather than merely asserted equivalent to it.
#[must_use]
pub fn set_sat_spec_form(c: Rgb, s: f32) -> Rgb {
    // Identify min / mid / max **by value on entry**, keeping the channel index so the
    // results go back where they came from.
    let mut idx = [0_usize, 1, 2];
    let v = c.to_array();
    idx.sort_by(|&a, &b| v[a].total_cmp(&v[b]));
    let (i_min, i_mid, i_max) = (idx[0], idx[1], idx[2]);

    let mut out = [0.0_f32; 3];
    if v[i_max] > v[i_min] {
        out[i_mid] = ((v[i_mid] - v[i_min]) * s) / (v[i_max] - v[i_min]);
        out[i_max] = s;
    } else {
        out[i_mid] = 0.0;
        out[i_max] = 0.0;
    }
    out[i_min] = 0.0;
    Rgb::from(out)
}

/// `05` §2.1 mode 23 / §2.8 — Hue.
///
/// `Hue(Cb, Cs) = SetLum(SetSat(Cs, Sat(Cb)), Lum(Cb))`
#[must_use]
pub fn hue(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(set_sat(cs, sat(cb)), lum(cb))
}

/// `05` §2.1 mode 24 / §2.8 — Saturation.
///
/// `Saturation(Cb, Cs) = SetLum(SetSat(Cb, Sat(Cs)), Lum(Cb))`
#[must_use]
pub fn saturation(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(set_sat(cb, sat(cs)), lum(cb))
}

/// `05` §2.1 mode 25 / §2.8 — Color.
///
/// `Color(Cb, Cs) = SetLum(Cs, Lum(Cb))`
#[must_use]
pub fn color(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(cs, lum(cb))
}

/// `05` §2.1 mode 26 / §2.8 — Luminosity.
///
/// `Luminosity(Cb, Cs) = SetLum(Cb, Lum(Cs))`
#[must_use]
pub fn luminosity(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(cb, lum(cs))
}

/// `05` §2.6 — Darker Color. `(L(Cb) <= L(Cs)) ? Cb : Cs`.
///
/// Selects the **entire RGB triple atomically**, so the result always equals either
/// `Cb` or `Cs` exactly and no new colour is ever synthesized — unlike Darken, which
/// mixes channels from both operands. Photoshop-only; in neither PDF nor W3C.
///
/// > **[UNVERIFIED] — which weights.** `05` §2.6: Adobe's documentation says *"compares
/// > the total of all channel values"* (i.e. `R+G+B`), which a forum test case
/// > demonstrably disproves. Both PDF `Lum` `(0.3, 0.59, 0.11)` and Rec.709
/// > `(0.2126, 0.7152, 0.0722)` predict Photoshop's observed answer on that case, so it
/// > does not discriminate. **Psyclone uses [`lum`]** — the same function as
/// > Luminosity/Color, which is the internally consistent choice and what Juckett
/// > implements. Registered as **OQ-05-05**; `05` §14.4 carries four 8-bit
/// > discriminating pairs as `xfail` until measured against Photoshop.
///
/// > **[UNVERIFIED] — the tie comparator.** Juckett: *"I'm not sure if the
/// > implementation for Darker Color should use a `<` or `<=`."* `05` §2.6 chooses
/// > `<=` for Darker and `>` for Lighter, *"which makes the pair complementary — every
/// > input goes to exactly one of `{Cb, Cs}` and the two modes never both pick `Cs`."*
#[must_use]
pub fn darker_color(cb: Rgb, cs: Rgb) -> Rgb {
    if lum(cb) <= lum(cs) { cb } else { cs }
}

/// `05` §2.6 — Lighter Color. `(L(Cb) > L(Cs)) ? Cb : Cs`.
///
/// The complement of [`darker_color`]; see its `[UNVERIFIED]` notes and OQ-05-05.
#[must_use]
pub fn lighter_color(cb: Rgb, cs: Rgb) -> Rgb {
    if lum(cb) > lum(cs) { cb } else { cs }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn close(a: f32, b: f32, tol: f32, what: &str) {
        assert!((a - b).abs() <= tol, "{what}: {a} vs {b}");
    }

    /// `05` §2.8's own helper asserts, listed at the end of the section and repeated in
    /// §14.4.
    #[test]
    fn helper_asserts_from_05_2_8() {
        close(lum(Rgb::new(0.2, 0.6, 0.9)), 0.513, 5e-7, "Lum");
        close(sat(Rgb::new(0.2, 0.6, 0.9)), 0.7, 5e-7, "Sat");

        let a = set_lum(Rgb::new(1.0, 0.0, 0.0), 0.9); // fires x > 1
        close(a.r, 1.0, 5e-7, "SetLum r");
        close(a.g, 0.857_143, 5e-7, "SetLum g");
        close(a.b, 0.857_143, 5e-7, "SetLum b");

        let b = set_lum(Rgb::new(0.0, 0.0, 1.0), 0.05); // fires n < 0
        close(b.r, 0.0, 5e-7, "SetLum r");
        close(b.g, 0.0, 5e-7, "SetLum g");
        close(b.b, 0.454_545, 5e-7, "SetLum b");

        let c = set_lum(Rgb::splat(1.0), 0.5);
        close(c.r, 0.5, 5e-7, "SetLum grey");

        let d = set_sat(Rgb::new(0.8, 0.3, 0.1), 0.7);
        close(d.r, 0.7, 5e-7, "SetSat r");
        close(d.g, 0.2, 5e-7, "SetSat g");
        close(d.b, 0.0, 5e-7, "SetSat b");

        // The tie case §2.8 says the branch-free form sidesteps.
        let e = set_sat(Rgb::new(0.5, 0.5, 0.2), 0.7);
        close(e.r, 0.7, 5e-7, "SetSat tie r");
        close(e.g, 0.7, 5e-7, "SetSat tie g");
        close(e.b, 0.0, 5e-7, "SetSat tie b");

        assert_eq!(set_sat(Rgb::splat(0.5), 0.7), Rgb::splat(0.0));
    }

    /// `05` §2.8: the branch-free form is *"provably equivalent"* to the spec's
    /// permuting form. Assert it rather than believe it.
    #[test]
    fn branch_free_set_sat_matches_the_iso_permuting_form() {
        // A deterministic lattice plus the forced-tie cases §2.8 names. No RNG:
        // `10` §12.3 rule 2 forbids an unseeded one, and a lattice is reviewable.
        let steps = [0.0_f32, 0.1, 0.25, 0.5, 0.5, 0.75, 0.9, 1.0];
        for &r in &steps {
            for &g in &steps {
                for &b in &steps {
                    for &s in &[0.0_f32, 0.3, 0.7, 1.0] {
                        let a = set_sat(Rgb::new(r, g, b), s);
                        let e = set_sat_spec_form(Rgb::new(r, g, b), s);
                        for (x, y) in a.to_array().into_iter().zip(e.to_array()) {
                            assert!(
                                (x - y).abs() <= 1e-6,
                                "SetSat(({r},{g},{b}), {s}): branch-free {a:?} vs spec {e:?}"
                            );
                        }
                    }
                }
            }
        }
    }

    /// INV-C5 — `Lum(SetLum(C, l)) == l` for all `C` and all `l ∈ [0,1]`, after
    /// `ClipColor`. `10` §3.2 property P-8; `05` §14.4 notes the `x > 1` branch is where
    /// this breaks.
    #[test]
    fn set_lum_is_luminance_exact_inv_c5() {
        let steps = [0.0_f32, 0.05, 0.25, 0.5, 0.75, 0.95, 1.0];
        for &r in &steps {
            for &g in &steps {
                for &b in &steps {
                    for &l in &steps {
                        let got = lum(set_lum(Rgb::new(r, g, b), l));
                        assert!(
                            (got - l).abs() <= 2.441_406_2e-4,
                            "INV-C5: Lum(SetLum(({r},{g},{b}), {l})) = {got}"
                        );
                    }
                }
            }
        }
    }

    /// `05` §2.8: *"Both clip branches can fire for a high-chroma colour pushed to an
    /// extreme luminance."* If they could not, the ordering note would be moot.
    #[test]
    fn both_clip_branches_can_fire() {
        // Lum((2.0, -1.0, 0.5)) = 0.6 - 0.59 + 0.055 = 0.065; n = -1 < 0 and x = 2 > 1.
        let c = Rgb::new(2.0, -1.0, 0.5);
        assert!(c.min_channel() < 0.0 && c.max_channel() > 1.0);
        let out = clip_color(c);
        for v in out.to_array() {
            assert!(v.is_finite(), "clip_color produced {v}");
        }
        // ClipColor preserves Lum — that is the whole reason INV-C5 holds.
        assert!((lum(out) - lum(c)).abs() <= 2.441_406_2e-4);
    }

    /// `05` §2.6's complementarity claim: *"every input goes to exactly one of
    /// `{Cb, Cs}` and the two modes never both pick `Cs`."*
    #[test]
    fn darker_and_lighter_color_are_complementary() {
        let steps = [0.0_f32, 0.25, 0.5, 0.75, 1.0];
        for &r in &steps {
            for &g in &steps {
                for &b in &steps {
                    let cb = Rgb::new(r, g, b);
                    let cs = Rgb::new(b, r, g);
                    let d = darker_color(cb, cs);
                    let l = lighter_color(cb, cs);
                    assert!(d == cb || d == cs);
                    assert!(l == cb || l == cs);
                    // Exactly one of the two picks Cb, unless the operands are equal.
                    if cb != cs {
                        assert_ne!(d == cb, l == cb, "not complementary at {cb:?}/{cs:?}");
                    }
                }
            }
        }
    }

    /// `05` §14.4's sanity checks, stated in the prose rather than the table.
    #[test]
    fn the_two_sanity_checks_05_14_4_names() {
        // Row 1: Sat(Cs) == Sat(Cb) == 0.7, so SetSat is a no-op and Hue == Color.
        let cb = Rgb::new(0.2, 0.6, 0.9);
        let cs = Rgb::new(0.8, 0.3, 0.1);
        close(sat(cb), sat(cs), 5e-7, "Sat(Cb) == Sat(Cs)");
        let (h, c) = (hue(cb, cs), color(cb, cs));
        for (x, y) in h.to_array().into_iter().zip(c.to_array()) {
            close(x, y, 5e-7, "Hue == Color when Sat(Cb) == Sat(Cs)");
        }

        // Row 3: Sat(Cb) = 0, so a grey backdrop cannot receive a hue.
        let grey = Rgb::splat(0.5);
        let src = Rgb::new(0.9, 0.2, 0.4);
        for (x, y) in hue(grey, src).to_array().into_iter().zip(grey.to_array()) {
            close(x, y, 5e-7, "Hue over grey");
        }
        for (x, y) in saturation(grey, src)
            .to_array()
            .into_iter()
            .zip(grey.to_array())
        {
            close(x, y, 5e-7, "Saturation over grey");
        }
    }
}
