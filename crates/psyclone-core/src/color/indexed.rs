//! Indexed + 1-bit Bitmap mode helpers — **P6-13**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// 256-entry RGB palette.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Palette {
    pub colors: [[u8; 3]; 256],
}

impl Default for Palette {
    fn default() -> Self {
        let mut colors = [[0u8; 3]; 256];
        for (i, slot) in colors.iter_mut().enumerate() {
            let v = i as u8;
            *slot = [v, v, v];
        }
        Self { colors }
    }
}

/// Quantise RGBA8 to palette indices (nearest colour, no dither).
pub fn quantize_nearest(rgba: &[u8], n: usize, palette: &Palette, indices: &mut [u8]) {
    let count = n.min(indices.len()).min(rgba.len() / 4);
    for (i, idx_slot) in indices.iter_mut().enumerate().take(count) {
        let o = i * 4;
        let r = rgba.get(o).copied().unwrap_or(0);
        let g = rgba.get(o + 1).copied().unwrap_or(0);
        let b = rgba.get(o + 2).copied().unwrap_or(0);
        let mut best = 0u8;
        let mut best_d = u32::MAX;
        for (pi, c) in palette.colors.iter().enumerate() {
            let dr = i32::from(r) - i32::from(c[0]);
            let dg = i32::from(g) - i32::from(c[1]);
            let db = i32::from(b) - i32::from(c[2]);
            let d = (dr * dr + dg * dg + db * db) as u32;
            if d < best_d {
                best_d = d;
                best = pi as u8;
                if d == 0 {
                    break;
                }
            }
        }
        *idx_slot = best;
    }
}

/// Expand indices through palette to RGBA8 (opaque).
pub fn indexed_to_rgba(indices: &[u8], palette: &Palette, rgba: &mut [u8]) {
    let n = indices.len().min(rgba.len() / 4);
    for (i, &idx) in indices.iter().enumerate().take(n) {
        let c = palette.colors[usize::from(idx)];
        let o = i * 4;
        if let Some(slot) = rgba.get_mut(o..o + 4) {
            slot[0] = c[0];
            slot[1] = c[1];
            slot[2] = c[2];
            slot[3] = 255;
        }
    }
}

/// Threshold to 1-bit.
pub fn threshold_1bit(gray: &[u8], threshold: u8, bits: &mut [u8]) {
    let n = gray.len().min(bits.len());
    for i in 0..n {
        if let (Some(&g), Some(slot)) = (gray.get(i), bits.get_mut(i)) {
            *slot = u8::from(g >= threshold);
        }
    }
}

/// Floyd–Steinberg dithered quantisation to palette indices (**P6-13**).
///
/// `width`/`height` describe the image layout of `rgba` (row-major RGBA8).
/// Error is diffused in sRGB 8-bit space (honest GIF-class dither).
pub fn quantize_floyd_steinberg(
    rgba: &[u8],
    width: u32,
    height: u32,
    palette: &Palette,
    indices: &mut [u8],
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if n == 0 || indices.len() < n || rgba.len() < n * 4 {
        return;
    }
    // Working buffers for error diffusion (f32 per channel).
    let mut rbuf = vec![0f32; n];
    let mut gbuf = vec![0f32; n];
    let mut bbuf = vec![0f32; n];
    for i in 0..n {
        let o = i * 4;
        rbuf[i] = f32::from(rgba[o]);
        gbuf[i] = f32::from(rgba[o + 1]);
        bbuf[i] = f32::from(rgba[o + 2]);
    }
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            let r = rbuf[i].clamp(0.0, 255.0);
            let g = gbuf[i].clamp(0.0, 255.0);
            let b = bbuf[i].clamp(0.0, 255.0);
            let mut best = 0u8;
            let mut best_d = f32::MAX;
            for (pi, c) in palette.colors.iter().enumerate() {
                let dr = r - f32::from(c[0]);
                let dg = g - f32::from(c[1]);
                let db = b - f32::from(c[2]);
                let d = dr * dr + dg * dg + db * db;
                if d < best_d {
                    best_d = d;
                    best = pi as u8;
                }
            }
            indices[i] = best;
            let pc = palette.colors[usize::from(best)];
            let er = r - f32::from(pc[0]);
            let eg = g - f32::from(pc[1]);
            let eb = b - f32::from(pc[2]);
            // FS weights: right 7/16, down-left 3/16, down 5/16, down-right 1/16
            let mut diffuse = |xx: usize, yy: usize, wr: f32| {
                if xx >= w || yy >= h {
                    return;
                }
                let j = yy * w + xx;
                rbuf[j] += er * wr;
                gbuf[j] += eg * wr;
                bbuf[j] += eb * wr;
            };
            if x + 1 < w {
                diffuse(x + 1, y, 7.0 / 16.0);
            }
            if y + 1 < h {
                if x > 0 {
                    diffuse(x - 1, y + 1, 3.0 / 16.0);
                }
                diffuse(x, y + 1, 5.0 / 16.0);
                if x + 1 < w {
                    diffuse(x + 1, y + 1, 1.0 / 16.0);
                }
            }
        }
    }
}

/// Convert 1-bit map to packed RGBA8 (0/255 gray).
pub fn bitmap_to_rgba8(bits: &[u8], rgba: &mut [u8]) {
    let n = bits.len().min(rgba.len() / 4);
    for i in 0..n {
        let v = if bits[i] != 0 { 255u8 } else { 0u8 };
        let o = i * 4;
        rgba[o] = v;
        rgba[o + 1] = v;
        rgba[o + 2] = v;
        rgba[o + 3] = 255;
    }
}

/// Bayer 4×4 ordered dither threshold map (0..15) scaled *16.
#[must_use]
pub fn bayer4_threshold(x: u32, y: u32) -> u8 {
    const M: [[u8; 4]; 4] = [
        [0, 8, 2, 10],
        [12, 4, 14, 6],
        [3, 11, 1, 9],
        [15, 7, 13, 5],
    ];
    M[(y as usize) & 3][(x as usize) & 3].saturating_mul(16)
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn quantize_black_white() {
        let mut pal = Palette::default();
        pal.colors[0] = [0, 0, 0];
        pal.colors[1] = [255, 255, 255];
        let rgba = [0u8, 0, 0, 255, 255, 255, 255, 255];
        let mut idx = [0u8; 2];
        quantize_nearest(&rgba, 2, &pal, &mut idx);
        assert_eq!(idx[0], 0);
        assert_eq!(idx[1], 1);
    }

    #[test]
    fn threshold_bits() {
        let g = [0u8, 200];
        let mut b = [0u8; 2];
        threshold_1bit(&g, 128, &mut b);
        assert_eq!(b, [0, 1]);
    }

    #[test]
    fn floyd_steinberg_runs() {
        // Two-entry palette only (rest black so nearest is 0 or 1).
        let mut pal = Palette::default();
        for c in pal.colors.iter_mut() {
            *c = [0, 0, 0];
        }
        pal.colors[0] = [0, 0, 0];
        pal.colors[1] = [255, 255, 255];
        // 2×2 mid gray → dither should hit both ends.
        let rgba = [128u8, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255];
        let mut idx = [0u8; 4];
        quantize_floyd_steinberg(&rgba, 2, 2, &pal, &mut idx);
        assert!(idx.iter().all(|&v| v == 0 || v == 1));
        let mut out = [0u8; 16];
        indexed_to_rgba(&idx, &pal, &mut out);
        assert_eq!(out[3], 255);
    }

    #[test]
    fn bitmap_expand() {
        let bits = [0u8, 1, 1, 0];
        let mut rgba = [0u8; 16];
        bitmap_to_rgba8(&bits, &mut rgba);
        assert_eq!(rgba[0], 0);
        assert_eq!(rgba[4], 255);
        assert_eq!(rgba[7], 255);
    }
}
