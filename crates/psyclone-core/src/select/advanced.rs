//! Advanced selection ops — **P3-21** scaffold, `06` section 3.5–3.8.
//!
//! Colour Range, Grow/Similar/Border/Smooth helpers on flat coverage.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use crate::vector::CoverageBuffer;

/// Colour Range: select pixels within RGB distance of target.
#[must_use]
pub fn colour_range_mask(
    width: u32,
    height: u32,
    rgba: &[u8],
    target: [u8; 3],
    fuzziness: f32,
) -> CoverageBuffer {
    let mut m = CoverageBuffer::new(width, height);
    let n = (width as usize) * (height as usize);
    let f = fuzziness.max(0.0);
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let dr = f32::from(rgba[o]) - f32::from(target[0]);
        let dg = f32::from(rgba[o + 1]) - f32::from(target[1]);
        let db = f32::from(rgba[o + 2]) - f32::from(target[2]);
        let dist = (dr * dr + dg * dg + db * db).sqrt();
        let cov = if f <= 0.0 {
            if dist < 0.5 { 255 } else { 0 }
        } else {
            ((1.0 - (dist / f).min(1.0)) * 255.0).round() as u8
        };
        m.data[i] = cov;
    }
    m
}

/// Grow selection by morphological max (dilate).
pub fn grow_selection(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    let src = mask.data.clone();
    morph_a8(mask.width, mask.height, &src, &mut mask.data, radius, true);
}

/// Contract via morphological min (erode).
pub fn contract_selection(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    let src = mask.data.clone();
    morph_a8(mask.width, mask.height, &src, &mut mask.data, radius, false);
}

/// Border: ring = dilate - erode.
#[must_use]
pub fn border_selection(mask: &CoverageBuffer, width_px: i32) -> CoverageBuffer {
    let mut dil = mask.clone();
    let mut ero = mask.clone();
    grow_selection(&mut dil, width_px);
    contract_selection(&mut ero, width_px);
    let mut out = CoverageBuffer::new(mask.width, mask.height);
    for i in 0..out.data.len() {
        out.data[i] = dil.data[i].saturating_sub(ero.data[i]);
    }
    out
}

/// Similar: expand selection to all pixels whose colour is within `fuzziness`
/// of any seed pixel currently selected (threshold ≥ 128). **P3-21**.
#[must_use]
pub fn similar_selection(
    width: u32,
    height: u32,
    rgba: &[u8],
    seed: &CoverageBuffer,
    fuzziness: f32,
) -> CoverageBuffer {
    let n = (width as usize).saturating_mul(height as usize);
    let mut seeds: Vec<[u8; 3]> = Vec::new();
    let sn = seed.data.len().min(n);
    for i in 0..sn {
        if seed.data[i] < 128 {
            continue;
        }
        let o = i * 4;
        if o + 2 < rgba.len() {
            seeds.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
        }
    }
    if seeds.is_empty() {
        return seed.clone();
    }
    // Cap seeds for O(pixels × seeds) cost.
    if seeds.len() > 64 {
        seeds.truncate(64);
    }
    let f = fuzziness.max(0.0);
    let mut out = CoverageBuffer::new(width, height);
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let pr = rgba[o];
        let pg = rgba[o + 1];
        let pb = rgba[o + 2];
        let mut best = f32::MAX;
        for s in &seeds {
            let dr = f32::from(pr) - f32::from(s[0]);
            let dg = f32::from(pg) - f32::from(s[1]);
            let db = f32::from(pb) - f32::from(s[2]);
            best = best.min((dr * dr + dg * dg + db * db).sqrt());
        }
        out.data[i] = if f <= 0.0 {
            if best < 0.5 { 255 } else { 0 }
        } else if best <= f {
            255
        } else {
            0
        };
    }
    out
}

/// Smooth coverage with box blur.
pub fn smooth_selection(mask: &mut CoverageBuffer, radius: i32) {
    if radius <= 0 {
        return;
    }
    let src = mask.data.clone();
    let w = mask.width as i32;
    let h = mask.height as i32;
    let r = radius;
    let mut tmp = vec![0u8; src.len()];
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sx = (x + d).clamp(0, w - 1);
                acc += u32::from(src[(y * w + sx) as usize]);
                c += 1;
            }
            tmp[(y * w + x) as usize] = (acc / c) as u8;
        }
    }
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0u32;
            let mut c = 0u32;
            for d in -r..=r {
                let sy = (y + d).clamp(0, h - 1);
                acc += u32::from(tmp[(sy * w + x) as usize]);
                c += 1;
            }
            mask.data[(y * w + x) as usize] = (acc / c) as u8;
        }
    }
}

fn morph_a8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, is_max: bool) {
    let wi = w as i32;
    let hi = h as i32;
    let r = radius;
    for y in 0..hi {
        for x in 0..wi {
            let mut v = if is_max { 0u8 } else { 255u8 };
            for dy in -r..=r {
                for dx in -r..=r {
                    let sx = (x + dx).clamp(0, wi - 1);
                    let sy = (y + dy).clamp(0, hi - 1);
                    let s = src[(sy * wi + sx) as usize];
                    v = if is_max { v.max(s) } else { v.min(s) };
                }
            }
            dst[(y * wi + x) as usize] = v;
        }
    }
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn colour_range_selects_target() {
        let mut rgba = vec![0u8; 4 * 4 * 4];
        rgba[0] = 200;
        rgba[1] = 10;
        rgba[2] = 10;
        rgba[3] = 255;
        let m = colour_range_mask(4, 4, &rgba, [200, 10, 10], 30.0);
        assert!(m.data[0] > 200);
    }

    #[test]
    fn grow_expands() {
        let mut m = CoverageBuffer::new(8, 8);
        m.data[(4 * 8 + 4) as usize] = 255;
        grow_selection(&mut m, 1);
        assert!(m.data[(4 * 8 + 5) as usize] > 0);
    }

    #[test]
    fn similar_picks_matching_colour() {
        // 2×1: left red selected seed, right also red
        let rgba = vec![200, 10, 10, 255, 200, 10, 10, 255];
        let mut seed = CoverageBuffer::new(2, 1);
        seed.data[0] = 255;
        let m = similar_selection(2, 1, &rgba, &seed, 20.0);
        assert_eq!(m.data[0], 255);
        assert_eq!(m.data[1], 255);
    }
}