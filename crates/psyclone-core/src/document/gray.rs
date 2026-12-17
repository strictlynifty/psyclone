//! Grayscale document helpers — **P4-22**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Convert straight RGBA8 to grayscale luminance, keep alpha.
pub fn rgba_to_gray_rgba(src: &[u8], dst: &mut [u8]) {
    let n = src.len().min(dst.len()) / 4;
    for i in 0..n {
        let o = i * 4;
        let y = (0.299 * f32::from(src[o])
            + 0.587 * f32::from(src[o + 1])
            + 0.114 * f32::from(src[o + 2]))
        .round()
        .clamp(0.0, 255.0) as u8;
        dst[o] = y;
        dst[o + 1] = y;
        dst[o + 2] = y;
        dst[o + 3] = src[o + 3];
    }
}

/// Expand gray+alpha plane pair to RGBA.
pub fn ga_to_rgba(g: &[u8], a: &[u8], n: usize, dst: &mut [u8]) {
    for i in 0..n {
        let o = i * 4;
        let gv = g.get(i).copied().unwrap_or(0);
        let av = a.get(i).copied().unwrap_or(255);
        if o + 3 < dst.len() {
            dst[o] = gv;
            dst[o + 1] = gv;
            dst[o + 2] = gv;
            dst[o + 3] = av;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gray_preserves_alpha() {
        let src = [10u8, 20, 30, 128];
        let mut dst = [0u8; 4];
        rgba_to_gray_rgba(&src, &mut dst);
        assert_eq!(dst[3], 128);
        assert_eq!(dst[0], dst[1]);
    }

    #[test]
    fn luminance_weights() {
        // pure red → ~0.299*255 ≈ 76
        let src = [255u8, 0, 0, 255];
        let mut dst = [0u8; 4];
        rgba_to_gray_rgba(&src, &mut dst);
        assert!((dst[0] as i16 - 76).abs() <= 1);
    }

    #[test]
    fn ga_expand() {
        let g = [10u8, 20];
        let a = [255u8, 128];
        let mut dst = [0u8; 8];
        ga_to_rgba(&g, &a, 2, &mut dst);
        assert_eq!(dst[0], 10);
        assert_eq!(dst[3], 255);
        assert_eq!(dst[4], 20);
        assert_eq!(dst[7], 128);
    }
}
