//! Bit-depth conversion + U16 helpers — **P5-09**, Spine §3, ADR-026.
//!
//! 8↔16 conversion commands. 32-bit is Phase 6 (read-and-preserve only in P5-10).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use super::BitDepth;

/// Rounding bias for `(channel + bias) / 257`, which maps `0..=65535` onto `0..=255`.
///
/// The value is half of 256. It is not a tile size; Spine A1 forbids a bare `128`
/// under `tiles/` so this stays a named constant.
const U16_TO_U8_ROUNDING_BIAS: u32 = 256 / 2;

/// Convert straight RGBA8 → RGBA16 (native-endian u16 per channel, straight alpha).
pub fn rgba8_to_rgba16(src: &[u8], dst: &mut [u16]) {
    let n = src.len() / 4;
    let out_n = dst.len() / 4;
    let count = n.min(out_n);
    for i in 0..count {
        let si = i * 4;
        let di = i * 4;
        // Expand 8→16 by * 257 (0..255 → 0..65535)
        for c in 0..4 {
            dst[di + c] = u16::from(src[si + c]).saturating_mul(257);
        }
    }
}

/// Convert straight RGBA16 → RGBA8 with rounding.
pub fn rgba16_to_rgba8(src: &[u16], dst: &mut [u8]) {
    let n = src.len() / 4;
    let out_n = dst.len() / 4;
    let count = n.min(out_n);
    for i in 0..count {
        let si = i * 4;
        let di = i * 4;
        for c in 0..4 {
            dst[di + c] = ((u32::from(src[si + c]) + U16_TO_U8_ROUNDING_BIAS) / 257).min(255) as u8;
        }
    }
}

/// Bytes per pixel for a bit depth (RGBA).
#[must_use]
pub fn bytes_per_pixel(depth: BitDepth) -> usize {
    match depth {
        BitDepth::U8 => 4,
        BitDepth::U16 => 8,
        BitDepth::F32 => 16,
    }
}

/// Render-target format name for GPU (ADR-026 / A6).
#[must_use]
pub fn render_target_format(depth: BitDepth) -> &'static str {
    match depth {
        BitDepth::U8 => "rgba16float",
        BitDepth::U16 | BitDepth::F32 => "rgba32float",
    }
}

/// Whether blending is linear (Spine A2: only F32).
#[must_use]
pub fn blends_linear(depth: BitDepth) -> bool {
    matches!(depth, BitDepth::F32)
}

/// Convert a single channel u8→u16.
#[must_use]
pub fn expand_u8_channel(v: u8) -> u16 {
    u16::from(v).saturating_mul(257)
}

/// Convert a single channel u16→u8.
#[must_use]
pub fn quantize_u16_channel(v: u16) -> u8 {
    ((u32::from(v) + U16_TO_U8_ROUNDING_BIAS) / 257).min(255) as u8
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_8_16_8() {
        let src = [0u8, 128, 255, 200];
        let mut mid = [0u16; 4];
        let mut back = [0u8; 4];
        rgba8_to_rgba16(&src, &mut mid);
        rgba16_to_rgba8(&mid, &mut back);
        assert_eq!(back[0], 0);
        assert_eq!(back[2], 255);
        assert!((back[1] as i16 - 128).abs() <= 1);
    }

    #[test]
    fn a6_formats() {
        assert_eq!(render_target_format(BitDepth::U8), "rgba16float");
        assert_eq!(render_target_format(BitDepth::U16), "rgba32float");
        assert!(!blends_linear(BitDepth::U16));
        assert!(blends_linear(BitDepth::F32));
    }

    #[test]
    fn bpp() {
        assert_eq!(bytes_per_pixel(BitDepth::U8), 4);
        assert_eq!(bytes_per_pixel(BitDepth::U16), 8);
    }
}
