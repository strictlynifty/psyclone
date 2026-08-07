//! Adjustment LUT builders — **P2-09**, `01` §5.1.
//!
//! Build 256-entry per-channel LUTs from [`AdjustmentParams`] for GPU upload
//! and CPU parity. WGSL samples the same LUTs (`packages/gpu/shaders/adjust/`).

#![allow(missing_docs, clippy::indexing_slicing)]

use crate::document::{AdjustmentKind, AdjustmentParams, apply_adjustment_rgb};

/// 256-entry RGB LUTs (identity = i).
#[derive(Debug, Clone, PartialEq)]
pub struct RgbLut {
    pub r: [u8; 256],
    pub g: [u8; 256],
    pub b: [u8; 256],
}

impl RgbLut {
    #[must_use]
    pub fn identity() -> Self {
        let mut r = [0u8; 256];
        for (i, v) in r.iter_mut().enumerate() {
            *v = i as u8;
        }
        Self { r, g: r, b: r }
    }

    /// Apply LUT to one straight RGBA8 buffer in place.
    pub fn apply_rgba8(&self, buf: &mut [u8]) {
        let n = buf.len() / 4;
        for i in 0..n {
            let o = i * 4;
            buf[o] = self.r[buf[o] as usize];
            buf[o + 1] = self.g[buf[o + 1] as usize];
            buf[o + 2] = self.b[buf[o + 2] as usize];
        }
    }
}

/// Build LUTs from adjustment params (CPU reference for GPU parity).
#[must_use]
pub fn build_lut(params: &AdjustmentParams) -> RgbLut {
    let mut lut = RgbLut::identity();
    for i in 0..256 {
        let x = i as f32 / 255.0;
        let (r, g, b) = apply_adjustment_rgb(params, x, x, x);
        // For channel-coupled modes, sample full RGB cube corners is wrong;
        // use per-channel evaluation via apply_adjustment_rgb on pure channels.
        let (rr, _, _) = apply_adjustment_rgb(params, x, 0.0, 0.0);
        let (_, gg, _) = apply_adjustment_rgb(params, 0.0, x, 0.0);
        let (_, _, bb) = apply_adjustment_rgb(params, 0.0, 0.0, x);
        match params.kind() {
            AdjustmentKind::Invert
            | AdjustmentKind::BrightnessContrast
            | AdjustmentKind::Levels
            | AdjustmentKind::Curves
            | AdjustmentKind::Exposure => {
                // Separable on gray path is fine for these.
                lut.r[i] = (r * 255.0).round().clamp(0.0, 255.0) as u8;
                lut.g[i] = (g * 255.0).round().clamp(0.0, 255.0) as u8;
                lut.b[i] = (b * 255.0).round().clamp(0.0, 255.0) as u8;
            }
            _ => {
                // Use independent channel probes as approximate 1D LUTs.
                lut.r[i] = (rr * 255.0).round().clamp(0.0, 255.0) as u8;
                lut.g[i] = (gg * 255.0).round().clamp(0.0, 255.0) as u8;
                lut.b[i] = (bb * 255.0).round().clamp(0.0, 255.0) as u8;
            }
        }
    }
    // Invert/levels etc. already set; for true gray-coupled invert the pure-channel
    // probe is wrong — fix invert explicitly:
    if matches!(params, AdjustmentParams::Invert) {
        for i in 0..256 {
            lut.r[i] = 255 - i as u8;
            lut.g[i] = 255 - i as u8;
            lut.b[i] = 255 - i as u8;
        }
    }
    lut
}

/// Pack LUTs as 256×1 RGBA8 texture bytes (R,G,B,255) for GPU upload.
#[must_use]
pub fn pack_lut_texture(lut: &RgbLut) -> Vec<u8> {
    let mut out = Vec::with_capacity(256 * 4);
    for i in 0..256 {
        out.push(lut.r[i]);
        out.push(lut.g[i]);
        out.push(lut.b[i]);
        out.push(255);
    }
    out
}


/// Histogram equalize on straight RGBA8 (luminance mapping).
pub fn equalize_rgba8(width: u32, height: u32, src: &[u8], dst: &mut [u8]) {
    let n = (width as usize) * (height as usize);
    if src.len() < n * 4 || dst.len() < n * 4 {
        return;
    }
    let mut hist = [0u32; 256];
    for i in 0..n {
        let o = i * 4;
        let y = (0.299 * f32::from(src[o])
            + 0.587 * f32::from(src[o + 1])
            + 0.114 * f32::from(src[o + 2]))
        .round()
        .clamp(0.0, 255.0) as usize;
        hist[y] += 1;
    }
    let mut cdf = [0u32; 256];
    let mut sum = 0u32;
    let mut cdf_min = 0u32;
    for i in 0..256 {
        sum += hist[i];
        cdf[i] = sum;
        if cdf_min == 0 && sum > 0 {
            cdf_min = sum;
        }
    }
    let total = sum.max(1);
    let mut map = [0u8; 256];
    for i in 0..256 {
        if total == cdf_min {
            map[i] = i as u8;
        } else {
            let v = ((cdf[i].saturating_sub(cdf_min)) as f32 / (total - cdf_min) as f32) * 255.0;
            map[i] = v.round().clamp(0.0, 255.0) as u8;
        }
    }
    for i in 0..n {
        let o = i * 4;
        let y = (0.299 * f32::from(src[o])
            + 0.587 * f32::from(src[o + 1])
            + 0.114 * f32::from(src[o + 2]))
        .round()
        .clamp(0.0, 255.0) as usize;
        let ny = f32::from(map[y]);
        let oy = (0.299 * f32::from(src[o])
            + 0.587 * f32::from(src[o + 1])
            + 0.114 * f32::from(src[o + 2]))
        .max(1e-3);
        let s = ny / oy;
        for c in 0..3 {
            dst[o + c] = (f32::from(src[o + c]) * s).round().clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}
#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn invert_lut_is_complement() {
        let lut = build_lut(&AdjustmentParams::Invert);
        assert_eq!(lut.r[0], 255);
        assert_eq!(lut.r[255], 0);
        assert_eq!(lut.r[100], 155);
    }

    #[test]
    fn identity_brightness_zero() {
        let p = AdjustmentParams::BrightnessContrast {
            brightness: 0.0,
            contrast: 0.0,
        };
        let lut = build_lut(&p);
        // approximately identity
        assert!((lut.r[128] as i16 - 128).abs() <= 2);
    }

    #[test]
    fn pack_is_1024_bytes() {
        assert_eq!(pack_lut_texture(&RgbLut::identity()).len(), 1024);
    }

    #[test]
    fn posterize_lut_quantizes() {
        // P3-19: 2 levels → only 0 and 255 for pure channels.
        let lut = build_lut(&AdjustmentParams::Posterize { levels: 2 });
        assert_eq!(lut.r[0], 0);
        assert_eq!(lut.r[255], 255);
        assert_eq!(lut.r[64], 0);
        assert_eq!(lut.r[200], 255);
    }

    #[test]
    fn threshold_lut_is_binary() {
        // Threshold uses luminance; pure-channel LUT is approximate for R/G/B probes.
        let lut = build_lut(&AdjustmentParams::Threshold { level: 128 });
        assert!(lut.r[0] == 0 || lut.r[0] == 255);
        assert!(lut.r[255] == 0 || lut.r[255] == 255);
    }

    #[test]
    fn pack_invert_matches_channel_layout() {
        let packed = pack_lut_texture(&build_lut(&AdjustmentParams::Invert));
        assert_eq!(packed.len(), 1024);
        // texel i: (255-i, 255-i, 255-i, 255)
        assert_eq!(packed[0], 255);
        assert_eq!(packed[1], 255);
        assert_eq!(packed[2], 255);
        assert_eq!(packed[3], 255);
        assert_eq!(packed[255 * 4], 0);
        assert_eq!(packed[255 * 4 + 3], 255);
    }
}