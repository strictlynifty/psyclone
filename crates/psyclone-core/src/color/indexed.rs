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
}
