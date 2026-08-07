//! CPU composite path — **P1-14**, `05` §1–§2, §11.
//!
//! Independent transcription of the normative blend table. **Does not import
//! `psyclone-testkit`** (oracle independence: `09` §5.1, `10` §5.2). Conformance
//! tests compare this module against `tests/fixtures/blend-vectors.json` (the Table
//! oracle) at `EPS_TABLE`.
//!
//! Conventions (must match the fixture preamble):
//! - Color Dodge / Color Burn: W3C backdrop-guard first
//! - Soft Light: W3C/PDF cubic `D(x)`
//! - Hard Mix: direct additive threshold
//! - Divide: backdrop guard first (`Divide(0,0)=0`)
//! - Darker/Lighter Color: `Lum = 0.3R+0.59G+0.11B`

use crate::document::BlendMode as DocBlendMode;

/// Absolute tolerance for table comparisons (`10` §4.3 R-A).
pub const EPS_TABLE: f32 = 5e-7;
/// Divisor floor (`05` §2.3).
pub const EPS: f32 = 1e-6;

/// `05` §11.3 TOL_ABS by op class (f32 path, no f16).
pub const TOL_ABS_SEPARABLE: f32 = 1e-5;
pub const TOL_ABS_SOFT_LIGHT: f32 = 1e-4;
pub const TOL_ABS_NON_SEPARABLE: f32 = 1e-4;

/// Straight-alpha RGB in document working space, `[0,1]`.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Rgb {
    pub r: f32,
    pub g: f32,
    pub b: f32,
}

impl Rgb {
    #[must_use]
    pub const fn new(r: f32, g: f32, b: f32) -> Self {
        Self { r, g, b }
    }
    #[must_use]
    pub const fn splat(v: f32) -> Self {
        Self { r: v, g: v, b: v }
    }
    #[must_use]
    pub fn clamped(self) -> Self {
        Self {
            r: clamp01(self.r),
            g: clamp01(self.g),
            b: clamp01(self.b),
        }
    }
    #[must_use]
    pub fn map(self, f: impl Fn(f32) -> f32) -> Self {
        Self {
            r: f(self.r),
            g: f(self.g),
            b: f(self.b),
        }
    }
    #[must_use]
    pub fn zip(self, o: Self, f: impl Fn(f32, f32) -> f32) -> Self {
        Self {
            r: f(self.r, o.r),
            g: f(self.g, o.g),
            b: f(self.b, o.b),
        }
    }
    #[must_use]
    pub fn min_channel(self) -> f32 {
        self.r.min(self.g).min(self.b)
    }
    #[must_use]
    pub fn max_channel(self) -> f32 {
        self.r.max(self.g).max(self.b)
    }
}

/// Result of one pixel composite (`05` §1.3).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct CompositeOut {
    pub color: Rgb,
    pub alpha: f32,
    pub premultiplied: Rgb,
}

impl CompositeOut {
    #[must_use]
    pub const fn transparent() -> Self {
        Self {
            color: Rgb::splat(0.0),
            alpha: 0.0,
            premultiplied: Rgb::splat(0.0),
        }
    }
}

/// One composite problem.
#[derive(Debug, Clone, Copy)]
pub struct AlphaCase {
    pub mode: DocBlendMode,
    pub cb: Rgb,
    pub cs: Rgb,
    pub alpha_b: f32,
    pub alpha_s: f32,
}

#[must_use]
#[inline]
#[allow(clippy::manual_clamp)]
pub fn clamp01(x: f32) -> f32 {
    x.min(1.0).max(0.0)
}

// ── Separable B() ───────────────────────────────────────────────────────────

#[must_use]
#[inline]
pub fn normal(_cb: f32, cs: f32) -> f32 {
    cs
}
#[must_use]
#[inline]
pub fn darken(cb: f32, cs: f32) -> f32 {
    cb.min(cs)
}
#[must_use]
#[inline]
pub fn multiply(cb: f32, cs: f32) -> f32 {
    cb * cs
}
#[must_use]
pub fn color_burn(cb: f32, cs: f32) -> f32 {
    if cb >= 1.0 {
        1.0
    } else if cs <= 0.0 {
        0.0
    } else {
        1.0 - ((1.0 - cb) / cs.max(EPS)).min(1.0)
    }
}
#[must_use]
#[inline]
pub fn linear_burn(cb: f32, cs: f32) -> f32 {
    clamp01(cb + cs - 1.0)
}
#[must_use]
#[inline]
pub fn lighten(cb: f32, cs: f32) -> f32 {
    cb.max(cs)
}
#[must_use]
#[inline]
pub fn screen(cb: f32, cs: f32) -> f32 {
    cb + cs - cb * cs
}
#[must_use]
pub fn color_dodge(cb: f32, cs: f32) -> f32 {
    if cb <= 0.0 {
        0.0
    } else if cs >= 1.0 {
        1.0
    } else {
        (cb / (1.0 - cs).max(EPS)).min(1.0)
    }
}
#[must_use]
#[inline]
pub fn linear_dodge(cb: f32, cs: f32) -> f32 {
    clamp01(cb + cs)
}
#[must_use]
#[inline]
pub fn hard_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        multiply(cb, 2.0 * cs)
    } else {
        screen(cb, 2.0 * cs - 1.0)
    }
}
#[must_use]
#[inline]
pub fn overlay(cb: f32, cs: f32) -> f32 {
    hard_light(cs, cb)
}
#[must_use]
#[inline]
pub fn soft_light_d(x: f32) -> f32 {
    if x <= 0.25 {
        ((16.0 * x - 12.0) * x + 4.0) * x
    } else {
        x.sqrt()
    }
}
#[must_use]
pub fn soft_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        cb - (1.0 - 2.0 * cs) * cb * (1.0 - cb)
    } else {
        cb + (2.0 * cs - 1.0) * (soft_light_d(cb) - cb)
    }
}
#[must_use]
pub fn vivid_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        let s = 2.0 * cs;
        if cb >= 1.0 {
            return 1.0;
        }
        if s <= 0.0 {
            return 0.0;
        }
        1.0 - ((1.0 - cb) / s.max(EPS)).min(1.0)
    } else {
        let s = 2.0 * cs - 1.0;
        if cb <= 0.0 {
            return 0.0;
        }
        if s >= 1.0 {
            return 1.0;
        }
        (cb / (1.0 - s).max(EPS)).min(1.0)
    }
}
#[must_use]
#[inline]
pub fn linear_light(cb: f32, cs: f32) -> f32 {
    clamp01(cb + 2.0 * cs - 1.0)
}
#[must_use]
#[inline]
pub fn pin_light(cb: f32, cs: f32) -> f32 {
    if cs <= 0.5 {
        cb.min(2.0 * cs)
    } else {
        cb.max(2.0 * cs - 1.0)
    }
}
#[must_use]
#[inline]
pub fn hard_mix(cb: f32, cs: f32) -> f32 {
    if cb + cs >= 1.0 {
        1.0
    } else {
        0.0
    }
}
#[must_use]
#[inline]
pub fn difference(cb: f32, cs: f32) -> f32 {
    (cb - cs).abs()
}
#[must_use]
#[inline]
pub fn exclusion(cb: f32, cs: f32) -> f32 {
    cb + cs - 2.0 * cb * cs
}
#[must_use]
#[inline]
pub fn subtract(cb: f32, cs: f32) -> f32 {
    (cb - cs).max(0.0)
}
#[must_use]
pub fn divide(cb: f32, cs: f32) -> f32 {
    if cb <= 0.0 {
        0.0
    } else if cs <= 0.0 {
        1.0
    } else {
        (cb / cs.max(EPS)).min(1.0)
    }
}

// ── Non-separable ───────────────────────────────────────────────────────────

#[must_use]
pub fn lum(c: Rgb) -> f32 {
    0.3 * c.r + 0.59 * c.g + 0.11 * c.b
}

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
    if x > 1.0 {
        let den = (x - l).max(EPS);
        c = c.map(|v| l + ((v - l) * (1.0 - l)) / den);
    }
    c
}

#[must_use]
pub fn set_lum(c: Rgb, l: f32) -> Rgb {
    let d = l - lum(c);
    clip_color(c.map(|v| v + d))
}

#[must_use]
pub fn sat(c: Rgb) -> f32 {
    c.max_channel() - c.min_channel()
}

#[must_use]
pub fn set_sat(c: Rgb, s: f32) -> Rgb {
    let mn = c.min_channel();
    let mx = c.max_channel();
    if mx <= mn {
        return Rgb::splat(0.0);
    }
    c.map(|v| (v - mn) * (s / (mx - mn)))
}

#[must_use]
pub fn hue(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(set_sat(cs, sat(cb)), lum(cb))
}
#[must_use]
pub fn saturation(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(set_sat(cb, sat(cs)), lum(cb))
}
#[must_use]
pub fn color(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(cs, lum(cb))
}
#[must_use]
pub fn luminosity(cb: Rgb, cs: Rgb) -> Rgb {
    set_lum(cb, lum(cs))
}
#[must_use]
pub fn darker_color(cb: Rgb, cs: Rgb) -> Rgb {
    if lum(cs) <= lum(cb) {
        cs
    } else {
        cb
    }
}
#[must_use]
pub fn lighter_color(cb: Rgb, cs: Rgb) -> Rgb {
    if lum(cs) > lum(cb) {
        cs
    } else {
        cb
    }
}

// ── Dispatch ────────────────────────────────────────────────────────────────

/// True when the mode is channel-wise separable.
#[must_use]
pub fn is_separable(mode: DocBlendMode) -> bool {
    mode != DocBlendMode::HUE
        && mode != DocBlendMode::SATURATION
        && mode != DocBlendMode::COLOR
        && mode != DocBlendMode::LUMINOSITY
        && mode != DocBlendMode::DARKER_COLOR
        && mode != DocBlendMode::LIGHTER_COLOR
        && mode != DocBlendMode::PASS
        && mode != DocBlendMode::DISSOLVE
}

/// Separable `B(Cb,Cs)` one channel. Inputs clamped (INV-C3).
#[must_use]
pub fn blend_channel(mode: DocBlendMode, cb: f32, cs: f32) -> f32 {
    let (cb, cs) = (clamp01(cb), clamp01(cs));
    if mode == DocBlendMode::NORMAL {
        normal(cb, cs)
    } else if mode == DocBlendMode::DARKEN {
        darken(cb, cs)
    } else if mode == DocBlendMode::MULTIPLY {
        multiply(cb, cs)
    } else if mode == DocBlendMode::COLOR_BURN {
        color_burn(cb, cs)
    } else if mode == DocBlendMode::LINEAR_BURN {
        linear_burn(cb, cs)
    } else if mode == DocBlendMode::LIGHTEN {
        lighten(cb, cs)
    } else if mode == DocBlendMode::SCREEN {
        screen(cb, cs)
    } else if mode == DocBlendMode::COLOR_DODGE {
        color_dodge(cb, cs)
    } else if mode == DocBlendMode::LINEAR_DODGE {
        linear_dodge(cb, cs)
    } else if mode == DocBlendMode::OVERLAY {
        overlay(cb, cs)
    } else if mode == DocBlendMode::SOFT_LIGHT {
        soft_light(cb, cs)
    } else if mode == DocBlendMode::HARD_LIGHT {
        hard_light(cb, cs)
    } else if mode == DocBlendMode::VIVID_LIGHT {
        vivid_light(cb, cs)
    } else if mode == DocBlendMode::LINEAR_LIGHT {
        linear_light(cb, cs)
    } else if mode == DocBlendMode::PIN_LIGHT {
        pin_light(cb, cs)
    } else if mode == DocBlendMode::HARD_MIX {
        hard_mix(cb, cs)
    } else if mode == DocBlendMode::DIFFERENCE {
        difference(cb, cs)
    } else if mode == DocBlendMode::EXCLUSION {
        exclusion(cb, cs)
    } else if mode == DocBlendMode::SUBTRACT {
        subtract(cb, cs)
    } else if mode == DocBlendMode::DIVIDE {
        divide(cb, cs)
    } else {
        normal(cb, cs)
    }
}

/// Full RGB `B(Cb, Cs)`.
#[must_use]
pub fn blend_rgb(mode: DocBlendMode, cb: Rgb, cs: Rgb) -> Rgb {
    let (cb, cs) = (cb.clamped(), cs.clamped());
    if mode == DocBlendMode::HUE {
        hue(cb, cs)
    } else if mode == DocBlendMode::SATURATION {
        saturation(cb, cs)
    } else if mode == DocBlendMode::COLOR {
        color(cb, cs)
    } else if mode == DocBlendMode::LUMINOSITY {
        luminosity(cb, cs)
    } else if mode == DocBlendMode::DARKER_COLOR {
        darker_color(cb, cs)
    } else if mode == DocBlendMode::LIGHTER_COLOR {
        lighter_color(cb, cs)
    } else if mode == DocBlendMode::PASS || mode == DocBlendMode::DISSOLVE {
        cs
    } else {
        cb.zip(cs, |b, s| blend_channel(mode, b, s))
    }
}

/// Straight-alpha composite (`05` §1.3 form). INV-C1/C2.
#[must_use]
pub fn composite_straight(case: &AlphaCase) -> CompositeOut {
    let (cb, cs) = (case.cb.clamped(), case.cs.clamped());
    let (ab, a_s) = (clamp01(case.alpha_b), clamp01(case.alpha_s));
    if a_s <= 0.0 && ab <= 0.0 {
        return CompositeOut::transparent();
    }
    let b = blend_rgb(case.mode, cb, cs);
    // W3C two-step: Cr = (1−αb)·Cs + αb·B; co = αs·Cr + αb·Cb·(1−αs)
    let cr = Rgb {
        r: (1.0 - ab) * cs.r + ab * b.r,
        g: (1.0 - ab) * cs.g + ab * b.g,
        b: (1.0 - ab) * cs.b + ab * b.b,
    };
    let ao = a_s + ab * (1.0 - a_s);
    let co = Rgb {
        r: a_s * cr.r + ab * cb.r * (1.0 - a_s),
        g: a_s * cr.g + ab * cb.g * (1.0 - a_s),
        b: a_s * cr.b + ab * cb.b * (1.0 - a_s),
    };
    if ao <= 0.0 {
        return CompositeOut::transparent();
    }
    let color = Rgb {
        r: clamp01(co.r / ao),
        g: clamp01(co.g / ao),
        b: clamp01(co.b / ao),
    };
    CompositeOut {
        color,
        alpha: clamp01(ao),
        premultiplied: co.map(clamp01),
    }
}

/// Map a PSD 4CC key string (from vectors) to [`DocBlendMode`].
#[must_use]
pub fn mode_from_key(key: &str) -> Option<DocBlendMode> {
    let b = key.as_bytes();
    if b.len() != 4 {
        return None;
    }
    let mut arr = [0u8; 4];
    for (i, slot) in arr.iter_mut().enumerate() {
        if let Some(v) = b.get(i) {
            *slot = *v;
        }
    }
    let m = DocBlendMode::from_bytes(arr);
    if m.is_known() {
        Some(m)
    } else {
        None
    }
}

/// Composite one straight RGBA8 pixel over another (document 8-bit path).
///
/// Channels are decoded as `v/255`, blended gamma-encoded (Spine C8), encoded back.
#[must_use]
pub fn composite_rgba8(
    backdrop: [u8; 4],
    source: [u8; 4],
    mode: DocBlendMode,
    opacity: u8,
) -> [u8; 4] {
    let decode = |c: u8| f32::from(c) / 255.0;
    let ab = decode(backdrop[3]);
    let a_s = decode(source[3]) * decode(opacity);
    let cb = Rgb::new(decode(backdrop[0]), decode(backdrop[1]), decode(backdrop[2]));
    let cs = Rgb::new(decode(source[0]), decode(source[1]), decode(source[2]));
    let out = composite_straight(&AlphaCase {
        mode,
        cb,
        cs,
        alpha_b: ab,
        alpha_s: a_s,
    });
    let enc = |v: f32| (v * 255.0).round().clamp(0.0, 255.0) as u8;
    [
        enc(out.color.r),
        enc(out.color.g),
        enc(out.color.b),
        enc(out.alpha),
    ]
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use serde::Deserialize;
    use std::fs;
    use std::path::PathBuf;

    #[derive(Deserialize)]
    struct Fixture {
        separable: serde_json::Map<String, serde_json::Value>,
        #[serde(rename = "nonSeparable")]
        non_separable: serde_json::Map<String, serde_json::Value>,
    }

    fn fixture_path() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/blend-vectors.json")
    }

    #[test]
    fn inv_c1_multiply_over_transparent_is_source() {
        let out = composite_straight(&AlphaCase {
            mode: DocBlendMode::MULTIPLY,
            cb: Rgb::splat(0.8),
            cs: Rgb::splat(0.4),
            alpha_b: 0.0,
            alpha_s: 1.0,
        });
        assert!((out.color.r - 0.4).abs() < 1e-5);
        assert!((out.alpha - 1.0).abs() < 1e-5);
    }

    #[test]
    fn soft_light_junction() {
        // SoftLight(0.25, 1.0) = 0.5  (C¹ junction of D(x))
        let v = soft_light(0.25, 1.0);
        assert!((v - 0.5).abs() < 1e-5, "got {v}");
    }

    #[test]
    fn separable_table_agreement() {
        let raw = fs::read_to_string(fixture_path()).expect("fixture");
        let fix: Fixture = serde_json::from_str(&raw).expect("json");
        let pairs = fix
            .separable
            .get("_pairs")
            .and_then(|v| v.as_array())
            .expect("pairs");
        let pairs: Vec<(f32, f32)> = pairs
            .iter()
            .map(|p| {
                let a = p.as_array().unwrap();
                (a[0].as_f64().unwrap() as f32, a[1].as_f64().unwrap() as f32)
            })
            .collect();

        for (key, vals) in &fix.separable {
            if key.starts_with('_') {
                continue;
            }
            let mode = mode_from_key(key).unwrap_or_else(|| panic!("unknown key {key}"));
            let expected = vals.as_array().expect("row");
            assert_eq!(expected.len(), pairs.len());
            for (i, (cb, cs)) in pairs.iter().enumerate() {
                let got = blend_channel(mode, *cb, *cs);
                let exp = expected[i].as_f64().unwrap() as f32;
                let err = (got - exp).abs();
                assert!(
                    err <= EPS_TABLE,
                    "{key}[{i}] B({cb},{cs}) got {got} exp {exp} Δ={err}"
                );
            }
        }
    }

    #[test]
    fn non_separable_table_agreement() {
        let raw = fs::read_to_string(fixture_path()).expect("fixture");
        let fix: Fixture = serde_json::from_str(&raw).expect("json");
        let triples = fix
            .non_separable
            .get("_triples")
            .and_then(|v| v.as_array())
            .expect("triples");
        let triples: Vec<(Rgb, Rgb)> = triples
            .iter()
            .map(|t| {
                let a = t.as_array().unwrap();
                let b = a[0].as_array().unwrap();
                let s = a[1].as_array().unwrap();
                (
                    Rgb::new(
                        b[0].as_f64().unwrap() as f32,
                        b[1].as_f64().unwrap() as f32,
                        b[2].as_f64().unwrap() as f32,
                    ),
                    Rgb::new(
                        s[0].as_f64().unwrap() as f32,
                        s[1].as_f64().unwrap() as f32,
                        s[2].as_f64().unwrap() as f32,
                    ),
                )
            })
            .collect();

        for (key, vals) in &fix.non_separable {
            if key.starts_with('_') {
                continue;
            }
            let mode = mode_from_key(key).unwrap_or_else(|| panic!("unknown key {key}"));
            let expected = vals.as_array().expect("row");
            assert_eq!(expected.len(), triples.len());
            for (i, (cb, cs)) in triples.iter().enumerate() {
                let got = blend_rgb(mode, *cb, *cs);
                let exp = expected[i].as_array().unwrap();
                let er = exp[0].as_f64().unwrap() as f32;
                let eg = exp[1].as_f64().unwrap() as f32;
                let eb = exp[2].as_f64().unwrap() as f32;
                for (g, e, ch) in [
                    (got.r, er, "r"),
                    (got.g, eg, "g"),
                    (got.b, eb, "b"),
                ] {
                    let err = (g - e).abs();
                    assert!(
                        err <= 5e-5,
                        "{key}[{i}].{ch} got {g} exp {e} Δ={err}"
                    );
                }
            }
        }
    }

    #[test]
    fn rgba8_normal_over_opaque() {
        let out = composite_rgba8(
            [100, 100, 100, 255],
            [200, 50, 50, 255],
            DocBlendMode::NORMAL,
            255,
        );
        assert_eq!(out, [200, 50, 50, 255]);
    }
}