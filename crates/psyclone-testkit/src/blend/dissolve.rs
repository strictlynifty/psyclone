//! `05` §2.7 — Dissolve: the deterministic threshold field and its hash.
//!
//! Spec: [`05-Compositing-and-Rendering.md` §2.7], transcribed.
//!
//! Dissolve is **not** a blend function. It is a per-pixel stochastic **alpha
//! quantizer** applied *before* compositing; the composite then runs with Normal.
//!
//! ```text
//! t = threshold(x, y)               ∈ [0,1), fixed per document-pixel location
//! α_eff = (α_s_total > t) ? 1 : 0   where α_s_total = layerOpacity · fillOpacity
//!                                                    · maskAlpha · pixelAlpha
//! Co = Normal composite with α_eff
//! ```
//!
//! Two consequences `05` §2.7 names: no anti-aliasing survives (soft edges become
//! speckle), and the threshold applies to the **combined** alpha, so a soft mask and a
//! low opacity slider feed the same threshold.
//!
//! # This is the one thing in the oracle that must be bit-exact
//!
//! `10` §4.3: *"Must be bit-exact — the dissolve hash. `lowbias32` is integer
//! arithmetic with wrapping multiplies; there is no float and no excuse. `05` §14.6's
//! five `lowbias32` pairs and four `threshold` rows are `assert_eq!` on `u32`, in all
//! three languages, **before any pixel is composited**. A mismatch is a porting error,
//! not a precision issue."*
//!
//! CLAUDE.md §10 states the same rule from the other side: *"Do not use
//! `Math.random()` anywhere a result must be reproducible."*
//!
//! # Not implemented here, deliberately
//!
//! `05` §2.7's **mip rule** (`L = 0` exact, `L = 1,2` composite-at-0-and-downsample,
//! `L ≥ 3` substitute the expectation) is a *compositor* concern owned by `05` §8.5,
//! not an oracle concern. So is the optional blue-noise field (**[UNVERIFIED]**,
//! OQ-05-06) — `05` §2.7 makes the hash the default *"because it has no tiling
//! period"*, and the oracle implements the default only.

/// The [`lowbias32`](https://github.com/skeeto/hash-prospector) finalizer, transcribed
/// from `05` §2.7.
///
/// ```text
/// lowbias32(h):  h ^= h >> 16;  h *= 0x7feb352d;
///                h ^= h >> 15;  h *= 0x846ca68b;
///                h ^= h >> 16;  return h
/// ```
///
/// Every multiplication **wraps** — `05` §2.7: *"Rust must use `wrapping_mul`."*
///
/// `lowbias32(0) = 0` is a fixed point, which is why `05` §2.7 makes the per-layer seed
/// normatively non-zero (see [`dissolve_mix`]).
#[must_use]
pub fn lowbias32(h: u32) -> u32 {
    let mut h = h;
    h ^= h >> 16;
    h = h.wrapping_mul(0x7feb_352d);
    h ^= h >> 15;
    h = h.wrapping_mul(0x846c_a68b);
    h ^= h >> 16;
    h
}

/// `05` §2.7's coordinate mixing step, before the finalizer.
///
/// ```text
/// u32 mix = (u32(x) * 0x9E3779B9) ^ (u32(y) * 0x85EBCA6B) ^ (seed * 0xC2B2AE35)
/// ```
///
/// `x` and `y` are **signed document-space integers reinterpreted bit-for-bit** as
/// `u32` (WGSL `bitcast<u32>`, GLSL `uint()` — value-preserving modulo 2³², i.e. the
/// two's-complement bit pattern — Rust `as u32`). Never screen coordinates: `05` §2.7
/// is explicit that hashing screen coordinates makes the pattern crawl under pan and
/// zoom.
///
/// `seed` is `LayerId`-derived and stable across sessions, so a `.psy` round-trip
/// reproduces the pattern exactly — an improvement over Photoshop, which
/// **[UNVERIFIED]** appears to use a session-scoped, non-persisted seed (Adobe
/// community thread `1138020` reports the pattern changing on save/reopen).
///
/// > **Normative (`05` §2.7): the per-layer seed is drawn from `[1, 2³²−1]` and is
/// > never 0**, because `lowbias32(0) = 0` would make the document origin `(0,0)`
/// > always opaque. This function does not enforce that — `05` §14.6's own threshold
/// > vectors use `seed = 0` precisely to exercise the fixed point — so the invariant
/// > belongs to layer creation. [`seed_is_valid`] is the predicate.
#[must_use]
pub fn dissolve_mix(x: i32, y: i32, seed: u32) -> u32 {
    ((x as u32).wrapping_mul(0x9E37_79B9))
        ^ ((y as u32).wrapping_mul(0x85EB_CA6B))
        ^ (seed.wrapping_mul(0xC2B2_AE35))
}

/// `05` §2.7's threshold field: `t ∈ [0,1)`, fixed per document-pixel location.
///
/// ```text
/// f32 t = f32(h >> 8) * (1.0 / 16777216.0)   // 24 bits → exactly representable in f32
/// ```
///
/// The shift takes the **high** 24 bits, *"because the low bits of a multiply-xorshift
/// finalizer are the weakest"*. 24 bits is exactly the f32 significand, so every value
/// this produces is exact and `t < 1.0` always.
#[must_use]
pub fn dissolve_threshold(x: i32, y: i32, seed: u32) -> f32 {
    let h = lowbias32(dissolve_mix(x, y, seed));
    // `h >> 8` is at most 2²⁴−1, which f32 represents exactly, and the divisor is a
    // power of two, so the multiply is exact too. `t` is therefore in [0, 1).
    ((h >> 8) as f32) * (1.0 / 16_777_216.0)
}

/// `05` §2.7's quantizer: `α_eff = (α_s_total > t) ? 1 : 0`.
///
/// `alpha_total` is the **combined** alpha —
/// `layerOpacity · fillOpacity · maskAlpha · pixelAlpha` — not the pixel's alpha alone.
/// The composite then proceeds with Normal at `α_eff`.
#[must_use]
pub fn dissolve_alpha(alpha_total: f32, x: i32, y: i32, seed: u32) -> f32 {
    if alpha_total > dissolve_threshold(x, y, seed) {
        1.0
    } else {
        0.0
    }
}

/// `05` §2.7's normative seed range: `[1, 2³²−1]`, never 0.
///
/// `10` §4.4 lists `dissolve_seed_is_never_zero` as a property over layer creation and
/// `.psy` round-trip. This is the predicate that property asserts.
#[must_use]
pub const fn seed_is_valid(seed: u32) -> bool {
    seed != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `05` §14.6 `dissolve.lowbias32`, `u32`-exact. `10` §4.3: *"there is no float and
    /// no excuse."* Duplicated from the fixture on purpose — this file must be provably
    /// right before the loader that reads the fixture is trusted.
    #[test]
    fn lowbias32_matches_05_14_6_bit_exactly() {
        assert_eq!(lowbias32(0), 0, "lowbias32(0) = 0 is a fixed point");
        assert_eq!(lowbias32(1), 1_753_845_952);
        assert_eq!(lowbias32(2), 3_507_691_905);
        assert_eq!(lowbias32(3), 1_408_362_973);
        assert_eq!(lowbias32(4_294_967_295), 1_734_902_346);
    }

    #[test]
    fn threshold_rows_match_05_14_6_bit_exactly() {
        // (x, y, seed, mix, h, t). `t` is `f64` because 05 §14.6 prints ten digits and
        // an f32 literal cannot carry them; the value itself is exact in f32.
        let rows: [(i32, i32, u32, u32, u32, f64); 4] = [
            (0, 0, 0, 0, 0, 0.0),
            (1, 0, 0, 2_654_435_769, 33_350_994, 0.007_765_114_3),
            (0, 1, 0, 2_246_822_507, 520_022_130, 0.121_077_060_7),
            (123, 456, 7, 3_661_968_904, 2_375_081_201, 0.552_991_628_6),
        ];
        for (x, y, seed, mix, h, t) in rows {
            assert_eq!(dissolve_mix(x, y, seed), mix, "mix({x},{y},{seed})");
            assert_eq!(lowbias32(dissolve_mix(x, y, seed)), h, "h({x},{y},{seed})");
            // `t` is exact by construction (24 bits / 2²⁴), so the only slack here is
            // the fixture's own ten printed digits.
            assert!(
                (f64::from(dissolve_threshold(x, y, seed)) - t).abs() < 5e-10,
                "t({x},{y},{seed}) = {}",
                dissolve_threshold(x, y, seed)
            );
        }
    }

    /// `10` §3.2 property P-12 and `05` §2.7's "t < 1.0" requirement, on a lattice.
    /// The proptest version lives in `tests/prop_blend.rs`.
    #[test]
    fn threshold_is_always_in_the_half_open_unit_interval() {
        for x in [-70_000_i32, -1, 0, 1, 4095, 30_000] {
            for y in [-70_000_i32, -1, 0, 1, 4095, 30_000] {
                for seed in [1_u32, 7, 0x8000_0000, u32::MAX] {
                    let t = dissolve_threshold(x, y, seed);
                    assert!((0.0..1.0).contains(&t), "t({x},{y},{seed}) = {t}");
                }
            }
        }
    }

    /// `05` §2.7: seed 0 makes the document origin always opaque, which is why the seed
    /// is normatively non-zero. Assert the failure mode exists, so the rule is not
    /// mistaken for superstition.
    #[test]
    fn seed_zero_makes_the_origin_always_opaque() {
        assert_eq!(dissolve_threshold(0, 0, 0), 0.0);
        // Any alpha above zero survives the threshold at the origin — the bug.
        assert_eq!(dissolve_alpha(f32::MIN_POSITIVE, 0, 0, 0), 1.0);
        assert!(!seed_is_valid(0));
        assert!(seed_is_valid(1) && seed_is_valid(u32::MAX));
    }

    /// Negative document coordinates must reinterpret bit-for-bit, not saturate or
    /// wrap through `i64`. `05` §2.7 names the exact cast in all three languages.
    #[test]
    fn negative_coordinates_reinterpret_as_twos_complement() {
        assert_eq!(
            dissolve_mix(-1, 0, 0),
            0xFFFF_FFFF_u32.wrapping_mul(0x9E37_79B9)
        );
        assert_eq!(dissolve_threshold(-1, -1, 3), dissolve_threshold(-1, -1, 3));
    }

    /// The threshold is a **pure function of `(x, y, seed)`** — the property that makes
    /// dissolve survive pan, zoom and redraw (`10` §4.4).
    #[test]
    fn threshold_is_pure_and_position_addressed() {
        let a: Vec<f32> = (0..64).map(|i| dissolve_threshold(i, 17, 42)).collect();
        let b: Vec<f32> = (0..64).map(|i| dissolve_threshold(i, 17, 42)).collect();
        assert_eq!(a, b, "not deterministic across calls");
        // A different seed must move the field; a different row must too.
        assert_ne!(
            a,
            (0..64)
                .map(|i| dissolve_threshold(i, 17, 43))
                .collect::<Vec<_>>()
        );
        assert_ne!(
            a,
            (0..64)
                .map(|i| dissolve_threshold(i, 18, 42))
                .collect::<Vec<_>>()
        );
    }
}
