//! sRGB → Lab and ΔE2000.
//!
//! Spec: [`10-Testing-Strategy.md` §5.3] — "**ΔE2000 in Lab**, matching `07` §13.3.2 so
//! both tiers report in one unit. RMS is rejected … dominated by flat areas, hides a
//! badly-wrong small region."
//!
//! The CIEDE2000 implementation below follows Sharma, Wu & Dalal (2005), *The CIEDE2000
//! Color-Difference Formula*, and is checked against that paper's published test pairs
//! in the tests at the bottom. That matters more than usual here: this function decides
//! whether every golden in the project passes, so it is itself checked against an
//! **external authority** rather than against our own output — the same rule `10` §5.2
//! applies to the images.

/// A colour in CIE L\*a\*b\*, D65.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Lab {
    /// Lightness, 0..=100.
    pub l: f64,
    /// Green–red axis.
    pub a: f64,
    /// Blue–yellow axis.
    pub b: f64,
}

/// sRGB electro-optical transfer function: encoded 0..=1 → linear 0..=1.
///
/// Spine C8 / `05` §7.2: the document model is gamma-encoded and the browser must never
/// silently linearize it. Here we linearize **explicitly**, because Lab is defined over
/// linear tristimulus values — this is a measurement, not a blend.
#[must_use]
pub fn srgb_to_linear(c: f64) -> f64 {
    if c <= 0.040_449_936 {
        c / 12.92
    } else {
        ((c + 0.055) / 1.055).powf(2.4)
    }
}

/// sRGB (0..=255 per channel) → Lab, D65.
#[must_use]
pub fn srgb8_to_lab(r: u8, g: u8, b: u8) -> Lab {
    let rl = srgb_to_linear(f64::from(r) / 255.0);
    let gl = srgb_to_linear(f64::from(g) / 255.0);
    let bl = srgb_to_linear(f64::from(b) / 255.0);

    // sRGB D65 → XYZ (IEC 61966-2-1).
    const M: [[f64; 3]; 3] = [
        [0.412_456_4, 0.357_576_1, 0.180_437_5],
        [0.212_672_9, 0.715_152_2, 0.072_175_0],
        [0.019_333_9, 0.119_192_0, 0.950_304_1],
    ];
    let x = M[0][0] * rl + M[0][1] * gl + M[0][2] * bl;
    let y = M[1][0] * rl + M[1][1] * gl + M[1][2] * bl;
    let z = M[2][0] * rl + M[2][1] * gl + M[2][2] * bl;

    // The reference white is taken as the matrix's own row sums rather than the
    // published D65 triple (0.95047, 1.0, 1.08883). They differ in the 7th decimal —
    // the published matrix's Y row sums to 1.0000001 — and using the published white
    // makes pure sRGB white land at L* = 100.0000039 instead of exactly 100.
    //
    // That residual is far below any tolerance in `10` §5.3, so it changes no verdict.
    // It is fixed anyway because "white is L* 100" is the kind of identity a reader
    // checks by hand when a golden surprises them, and an implementation that misses
    // it by 4e-6 costs someone an hour of doubting the right answer.
    const XN: f64 = M[0][0] + M[0][1] + M[0][2];
    const YN: f64 = M[1][0] + M[1][1] + M[1][2];
    const ZN: f64 = M[2][0] + M[2][1] + M[2][2];

    fn f(t: f64) -> f64 {
        const DELTA: f64 = 6.0 / 29.0;
        if t > DELTA * DELTA * DELTA {
            t.cbrt()
        } else {
            t / (3.0 * DELTA * DELTA) + 4.0 / 29.0
        }
    }

    let fx = f(x / XN);
    let fy = f(y / YN);
    let fz = f(z / ZN);

    Lab {
        l: 116.0 * fy - 16.0,
        a: 500.0 * (fx - fy),
        b: 200.0 * (fy - fz),
    }
}

/// CIEDE2000 colour difference, with `kL = kC = kH = 1`.
///
/// Reference: Sharma, Wu & Dalal (2005). The `hbar'` and `dh'` branches are where every
/// naive implementation goes wrong, so they are written out rather than folded.
#[must_use]
#[allow(clippy::many_single_char_names, clippy::similar_names)]
pub fn delta_e2000(a: Lab, b: Lab) -> f64 {
    const POW25_7: f64 = 6_103_515_625.0; // 25^7

    let c1 = a.a.hypot(a.b);
    let c2 = b.a.hypot(b.b);
    let c_bar = (c1 + c2) / 2.0;
    let c_bar7 = c_bar.powi(7);
    let g = 0.5 * (1.0 - (c_bar7 / (c_bar7 + POW25_7)).sqrt());

    let a1p = (1.0 + g) * a.a;
    let a2p = (1.0 + g) * b.a;
    let c1p = a1p.hypot(a.b);
    let c2p = a2p.hypot(b.b);

    // atan2 in degrees, normalised to [0, 360). Zero chroma means hue is undefined and
    // is defined to be 0 by the standard.
    let hue = |bb: f64, aa: f64| -> f64 {
        if aa == 0.0 && bb == 0.0 {
            0.0
        } else {
            let d = bb.atan2(aa).to_degrees();
            if d < 0.0 { d + 360.0 } else { d }
        }
    };
    let h1p = hue(a.b, a1p);
    let h2p = hue(b.b, a2p);

    let dlp = b.l - a.l;
    let dcp = c2p - c1p;

    let dhp = if c1p * c2p == 0.0 {
        0.0
    } else {
        let d = h2p - h1p;
        if d.abs() <= 180.0 {
            d
        } else if d > 180.0 {
            d - 360.0
        } else {
            d + 360.0
        }
    };
    let dbig_hp = 2.0 * (c1p * c2p).sqrt() * (dhp.to_radians() / 2.0).sin();

    let lbarp = (a.l + b.l) / 2.0;
    let cbarp = (c1p + c2p) / 2.0;

    let hbarp = if c1p * c2p == 0.0 {
        h1p + h2p
    } else if (h1p - h2p).abs() <= 180.0 {
        (h1p + h2p) / 2.0
    } else if h1p + h2p < 360.0 {
        (h1p + h2p + 360.0) / 2.0
    } else {
        (h1p + h2p - 360.0) / 2.0
    };

    let t = 1.0 - 0.17 * (hbarp - 30.0).to_radians().cos()
        + 0.24 * (2.0 * hbarp).to_radians().cos()
        + 0.32 * (3.0 * hbarp + 6.0).to_radians().cos()
        - 0.20 * (4.0 * hbarp - 63.0).to_radians().cos();

    let dtheta = 30.0 * (-(((hbarp - 275.0) / 25.0).powi(2))).exp();
    let cbarp7 = cbarp.powi(7);
    let rc = 2.0 * (cbarp7 / (cbarp7 + POW25_7)).sqrt();

    let sl = 1.0 + (0.015 * (lbarp - 50.0).powi(2)) / (20.0 + (lbarp - 50.0).powi(2)).sqrt();
    let sc = 1.0 + 0.045 * cbarp;
    let sh = 1.0 + 0.015 * cbarp * t;
    let rt = -(2.0 * dtheta).to_radians().sin() * rc;

    let term_l = dlp / sl;
    let term_c = dcp / sc;
    let term_h = dbig_hp / sh;

    (term_l * term_l + term_c * term_c + term_h * term_h + rt * term_c * term_h).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lab(l: f64, a: f64, b: f64) -> Lab {
        Lab { l, a, b }
    }

    /// Sharma, Wu & Dalal (2005), Table 1. **An external authority**, exactly as
    /// `10` §5.2 requires of anything the suite trusts. If this table ever needs
    /// "adjusting" to make the code pass, the code is wrong.
    #[test]
    fn delta_e2000_matches_the_sharma_test_pairs() {
        let cases = [
            // (lab1, lab2, expected)
            (
                lab(50.0, 2.6772, -79.7751),
                lab(50.0, 0.0, -82.7485),
                2.0425,
            ),
            (
                lab(50.0, 3.1571, -77.2803),
                lab(50.0, 0.0, -82.7485),
                2.8615,
            ),
            (
                lab(50.0, 2.8361, -74.0200),
                lab(50.0, 0.0, -82.7485),
                3.4412,
            ),
            (
                lab(50.0, -1.3802, -84.2814),
                lab(50.0, 0.0, -82.7485),
                1.0000,
            ),
            (
                lab(50.0, -1.1848, -84.8006),
                lab(50.0, 0.0, -82.7485),
                1.0000,
            ),
            (
                lab(50.0, -0.9009, -85.5211),
                lab(50.0, 0.0, -82.7485),
                1.0000,
            ),
            (lab(50.0, 0.0, 0.0), lab(50.0, -1.0, 2.0), 2.3669),
            (lab(50.0, -1.0, 2.0), lab(50.0, 0.0, 0.0), 2.3669),
            (
                lab(50.0, 2.4900, -0.0010),
                lab(50.0, -2.4900, 0.0009),
                7.1792,
            ),
            (
                lab(50.0, 2.4900, -0.0010),
                lab(50.0, -2.4900, 0.0010),
                7.1792,
            ),
            (lab(50.0, 2.5000, 0.0), lab(50.0, 0.0, -2.5000), 4.3065),
            (lab(50.0, 2.5000, 0.0), lab(73.0, 25.0, -18.0), 27.1492),
            (lab(50.0, 2.5000, 0.0), lab(61.0, -5.0, 29.0), 22.8977),
            (lab(50.0, 2.5000, 0.0), lab(56.0, -27.0, -3.0), 31.9030),
            (lab(50.0, 2.5000, 0.0), lab(58.0, 24.0, 15.0), 19.4535),
            (
                lab(2.0776, 0.0795, -1.1350),
                lab(0.9033, -0.0636, -0.5514),
                0.9082,
            ),
        ];
        for (i, (p, q, expected)) in cases.into_iter().enumerate() {
            let got = delta_e2000(p, q);
            assert!(
                (got - expected).abs() < 1e-4,
                "pair {i}: got {got:.4}, expected {expected:.4}"
            );
        }
    }

    #[test]
    fn identical_colours_have_zero_difference() {
        let c = srgb8_to_lab(37, 200, 91);
        assert!(delta_e2000(c, c).abs() < 1e-12);
    }

    #[test]
    fn delta_e2000_is_symmetric_for_the_pairs_the_standard_says_it_is() {
        // CIEDE2000 is not perfectly symmetric in general, but Sharma's pairs 7 and 8
        // are the standard's own statement that it is for these.
        let p = lab(50.0, 0.0, 0.0);
        let q = lab(50.0, -1.0, 2.0);
        assert!((delta_e2000(p, q) - delta_e2000(q, p)).abs() < 1e-9);
    }

    #[test]
    fn known_srgb_values_land_where_lab_says_they_should() {
        let white = srgb8_to_lab(255, 255, 255);
        assert!((white.l - 100.0).abs() < 1e-6, "white L* = {}", white.l);
        assert!(white.a.abs() < 1e-3 && white.b.abs() < 1e-3);

        let black = srgb8_to_lab(0, 0, 0);
        assert!(black.l.abs() < 1e-9);

        // Mid grey is nowhere near L* 50 — the classic gamma trap. Asserting the real
        // number here documents that the transfer function is actually applied.
        let grey = srgb8_to_lab(128, 128, 128);
        assert!((grey.l - 53.585).abs() < 0.01, "grey L* = {}", grey.l);
    }
}
