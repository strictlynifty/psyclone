//! F32 tile helpers — **P6-10**, Spine A2 (linear blend at 32-bit).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Convert straight RGBA8 → linear RGBA32F (approx sRGB decode).
pub fn rgba8_to_linear_f32(src: &[u8], dst: &mut [f32]) {
    let n = src.len().min(dst.len()) / 4;
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let u = f32::from(src[o + c]) / 255.0;
            dst[o + c] = srgb_to_linear(u);
        }
        dst[o + 3] = f32::from(src[o + 3]) / 255.0;
    }
}

/// Linear → display sRGB u8.
pub fn linear_f32_to_rgba8(src: &[f32], dst: &mut [u8]) {
    let n = src.len().min(dst.len()) / 4;
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let u = linear_to_srgb(src[o + c].clamp(0.0, 1.0));
            dst[o + c] = (u * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = (src[o + 3].clamp(0.0, 1.0) * 255.0).round() as u8;
    }
}

#[must_use]
pub fn srgb_to_linear(u: f32) -> f32 {
    if u <= 0.04045 {
        u / 12.92
    } else {
        ((u + 0.055) / 1.055).powf(2.4)
    }
}

#[must_use]
pub fn linear_to_srgb(u: f32) -> f32 {
    if u <= 0.0031308 {
        12.92 * u
    } else {
        1.055 * u.powf(1.0 / 2.4) - 0.055
    }
}

/// 32-bit documents blend linearly (Spine A2) — policy flag.
#[must_use]
pub fn f32_documents_blend_linear() -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn black_white_roundtrip() {
        let src = [0u8, 0, 0, 255, 255, 255, 255, 255];
        let mut mid = [0f32; 8];
        let mut back = [0u8; 8];
        rgba8_to_linear_f32(&src, &mut mid);
        linear_f32_to_rgba8(&mid, &mut back);
        assert_eq!(back[0], 0);
        assert!((back[4] as i16 - 255).abs() <= 1);
    }

    #[test]
    fn linear_policy() {
        assert!(f32_documents_blend_linear());
    }

    /// Spine A2: 32-bit multiply is in linear light, not gamma.
    /// 0.5 sRGB × 0.5 sRGB linear-multiply ≠ 0.5 gamma-multiply.
    #[test]
    fn multiply_differs_from_gamma_space() {
        assert!(f32_documents_blend_linear());
        let a_srgb = 0.5f32;
        let b_srgb = 0.5f32;
        let a_lin = srgb_to_linear(a_srgb);
        let b_lin = srgb_to_linear(b_srgb);
        let mul_lin = a_lin * b_lin;
        let mul_gamma = a_srgb * b_srgb;
        // Linear multiply of mid-grey is darker than gamma multiply.
        assert!(mul_lin < mul_gamma);
        let back = linear_to_srgb(mul_lin);
        assert!(back < mul_gamma);
    }
}
