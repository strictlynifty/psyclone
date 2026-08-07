//! Blend If evaluation — **P4-18**, `05` section 6.3.
//!
//! Per-channel this-layer / underlying ramps with optional split (soft) edges.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use crate::document::BlendIfRange;

/// Evaluate one channel's Blend If factor in [0,1] given sample `v` in [0,1]
/// and a range (8-bit style fields scaled to 0..255).
#[must_use]
pub fn range_factor(v: f32, range: BlendIfRange) -> f32 {
    let x = (v.clamp(0.0, 1.0) * 255.0).round() as u8;
    // Full range → 1
    if range.black_lo == 0 && range.black_hi == 0 && range.white_lo == 255 && range.white_hi == 255 {
        return 1.0;
    }
    // Outside hard cut
    if x < range.black_lo || x > range.white_hi {
        return 0.0;
    }
    // Soft black ramp [black_lo, black_hi]
    let mut f = 1.0f32;
    if range.black_hi > range.black_lo && x < range.black_hi {
        f = f.min(f32::from(x.saturating_sub(range.black_lo)) / f32::from(range.black_hi - range.black_lo));
    }
    // Soft white ramp [white_lo, white_hi]
    if range.white_hi > range.white_lo && x > range.white_lo {
        f = f.min(
            f32::from(range.white_hi.saturating_sub(x)) / f32::from(range.white_hi - range.white_lo),
        );
    }
    f.clamp(0.0, 1.0)
}

/// Combine this-layer and underlying factors (min = both must pass).
#[must_use]
pub fn evaluate_blend_if(
    this_rgb: [f32; 3],
    under_rgb: [f32; 3],
    this_ranges: &[BlendIfRange],
    under_ranges: &[BlendIfRange],
) -> f32 {
    let mut f = 1.0f32;
    // Gray = luminosity
    let this_y = 0.299 * this_rgb[0] + 0.587 * this_rgb[1] + 0.114 * this_rgb[2];
    let under_y = 0.299 * under_rgb[0] + 0.587 * under_rgb[1] + 0.114 * under_rgb[2];
    if let Some(r) = this_ranges.first() {
        f = f.min(range_factor(this_y, *r));
    }
    if let Some(r) = under_ranges.first() {
        f = f.min(range_factor(under_y, *r));
    }
    // Optional per-channel extras (indices 1..3)
    for (i, r) in this_ranges.iter().enumerate().skip(1).take(3) {
        f = f.min(range_factor(this_rgb[i - 1], *r));
    }
    for (i, r) in under_ranges.iter().enumerate().skip(1).take(3) {
        f = f.min(range_factor(under_rgb[i - 1], *r));
    }
    f.clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn full_range_is_one() {
        assert!((range_factor(0.5, BlendIfRange::full()) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn cuts_black() {
        let r = BlendIfRange {
            black_lo: 64,
            black_hi: 64,
            white_lo: 255,
            white_hi: 255,
        };
        assert_eq!(range_factor(0.1, r), 0.0);
        assert_eq!(range_factor(0.5, r), 1.0);
    }
}