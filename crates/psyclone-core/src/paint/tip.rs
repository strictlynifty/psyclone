//! Brush tip shape + hardness — **P2-20**, `06` §2.5.

#![allow(missing_docs)]

/// Procedural round tip.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct BrushTip {
    pub diameter_px: f32,
    /// 0 = soft, 1 = hard.
    pub hardness: f32,
}

impl Default for BrushTip {
    fn default() -> Self {
        Self {
            diameter_px: 20.0,
            hardness: 1.0,
        }
    }
}

/// Softness falloff at normalised radius r ∈ [0,1] (`06` §2.5).
#[must_use]
pub fn falloff(r: f32, hardness: f32) -> f32 {
    let r = r.clamp(0.0, 1.0);
    let h = hardness.clamp(0.0, 1.0);
    if r >= 1.0 {
        return 0.0;
    }
    // Hard edge: step. Soft: smoothstep from h to 1.
    if h >= 1.0 {
        return if r < 1.0 { 1.0 } else { 0.0 };
    }
    if r <= h {
        return 1.0;
    }
    let t = ((r - h) / (1.0 - h).max(1e-6)).clamp(0.0, 1.0);
    // smoothstep
    let s = t * t * (3.0 - 2.0 * t);
    1.0 - s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hard_tip_is_disk() {
        assert!((falloff(0.0, 1.0) - 1.0).abs() < 1e-6);
        assert!((falloff(0.99, 1.0) - 1.0).abs() < 1e-6);
        assert!(falloff(1.0, 1.0) < 1e-6);
    }

    #[test]
    fn soft_tip_ramps() {
        let mid = falloff(0.75, 0.0);
        assert!(mid > 0.0 && mid < 1.0);
    }
}
