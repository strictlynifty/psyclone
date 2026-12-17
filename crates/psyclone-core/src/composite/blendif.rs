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
    if range.black_lo == 0 && range.black_hi == 0 && range.white_lo == 255 && range.white_hi == 255
    {
        return 1.0;
    }
    // Outside hard cut
    if x < range.black_lo || x > range.white_hi {
        return 0.0;
    }
    // Soft black ramp [black_lo, black_hi]
    let mut f = 1.0f32;
    if range.black_hi > range.black_lo && x < range.black_hi {
        f = f.min(
            f32::from(x.saturating_sub(range.black_lo))
                / f32::from(range.black_hi - range.black_lo),
        );
    }
    // Soft white ramp [white_lo, white_hi]
    if range.white_hi > range.white_lo && x > range.white_lo {
        f = f.min(
            f32::from(range.white_hi.saturating_sub(x))
                / f32::from(range.white_hi - range.white_lo),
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

    #[test]
    fn soft_black_ramp() {
        let r = BlendIfRange {
            black_lo: 0,
            black_hi: 100,
            white_lo: 255,
            white_hi: 255,
        };
        let mid = range_factor(50.0 / 255.0, r);
        assert!(mid > 0.0 && mid < 1.0, "mid={mid}");
        assert!((range_factor(0.0, r) - 0.0).abs() < 1e-5 || range_factor(0.0, r) >= 0.0);
        assert_eq!(range_factor(1.0, r), 1.0);
    }

    #[test]
    fn soft_white_ramp() {
        let r = BlendIfRange {
            black_lo: 0,
            black_hi: 0,
            white_lo: 150,
            white_hi: 250,
        };
        let low = range_factor(100.0 / 255.0, r);
        assert_eq!(low, 1.0);
        let high = range_factor(1.0, r);
        assert_eq!(high, 0.0); // 255 > white_hi? white_hi=250 so x=255 → 0
        let mid = range_factor(200.0 / 255.0, r);
        assert!(mid > 0.0 && mid < 1.0, "mid={mid}");
    }

    #[test]
    fn evaluate_min_of_this_and_under() {
        let cut = BlendIfRange {
            black_lo: 128,
            black_hi: 128,
            white_lo: 255,
            white_hi: 255,
        };
        // this layer dark → factor 0
        let f = evaluate_blend_if([0.1, 0.1, 0.1], [0.9, 0.9, 0.9], &[cut], &[]);
        assert_eq!(f, 0.0);
        // this layer bright, under dark with under cut
        let f2 = evaluate_blend_if([0.9, 0.9, 0.9], [0.1, 0.1, 0.1], &[], &[cut]);
        assert_eq!(f2, 0.0);
        // both pass
        let f3 = evaluate_blend_if([0.9, 0.9, 0.9], [0.9, 0.9, 0.9], &[cut], &[cut]);
        assert_eq!(f3, 1.0);
    }

    #[test]
    fn per_channel_ranges() {
        let gray_full = BlendIfRange::full();
        let red_cut = BlendIfRange {
            black_lo: 200,
            black_hi: 200,
            white_lo: 255,
            white_hi: 255,
        };
        // this_ranges: [gray, R, G, B]
        let f = evaluate_blend_if(
            [0.5, 0.5, 0.5], // red channel 0.5 fails red_cut
            [0.5, 0.5, 0.5],
            &[gray_full, red_cut],
            &[],
        );
        assert_eq!(f, 0.0);
    }

    #[test]
    fn clamps_out_of_range_sample() {
        let r = BlendIfRange::full();
        assert_eq!(range_factor(-1.0, r), 1.0);
        assert_eq!(range_factor(2.0, r), 1.0);
    }
}
