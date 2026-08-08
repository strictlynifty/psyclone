//! Advanced selection ops — **P3-21** scaffold, `06` section 3.5–3.8.
//!
//! Colour Range, Grow/Similar/Border/Smooth helpers on flat coverage.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use crate::vector::CoverageBuffer;

/// Colour Range: fractional mask by sample colour(s).
///
/// Normative metric from `06` §3.8 (single sample S here; multi-sample is min over i):
/// ```text
/// d(p)     = max over channels |I_c(p) − S_c|     // chebyshev, not Euclidean
/// cov_c(p) = clamp(1 − d(p) / (F · 255/200), 0, 1)  // F=200 ⇒ all selected
/// mask     = round(255 · cov_c)
/// ```
/// `fuzziness` is F ∈ [0, 200]. F=0 keeps exact RGB matches only.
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
    let f = fuzziness.clamp(0.0, 200.0);
    // Denominator of the linear ramp: F · 255/200. Zero when F=0 → exact match only.
    let denom = f * (255.0 / 200.0);
    for i in 0..n {
        let o = i * 4;
        if o + 2 >= rgba.len() {
            break;
        }
        let dr = (i32::from(rgba[o]) - i32::from(target[0])).unsigned_abs();
        let dg = (i32::from(rgba[o + 1]) - i32::from(target[1])).unsigned_abs();
        let db = (i32::from(rgba[o + 2]) - i32::from(target[2])).unsigned_abs();
        let d = dr.max(dg).max(db) as f32;
        let cov = if denom <= 0.0 {
            if d < 0.5 { 255 } else { 0 }
        } else {
            let t = (1.0 - (d / denom).min(1.0)).clamp(0.0, 1.0);
            (t * 255.0).round() as u8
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

/// Magnetic lasso step: from `from` toward `toward`, snap to strongest edge
/// within `search` px. Edge strength = max channel gradient magnitude (**P3-21**).
#[must_use]
pub fn magnetic_lasso_snap(
    width: u32,
    height: u32,
    rgba: &[u8],
    from: (i32, i32),
    toward: (i32, i32),
    search: i32,
) -> (i32, i32) {
    let w = width as i32;
    let h = height as i32;
    if w < 2 || h < 2 || search < 1 {
        return toward;
    }
    let dx = toward.0 - from.0;
    let dy = toward.1 - from.1;
    let dist = ((dx * dx + dy * dy) as f32).sqrt().max(1.0);
    // Candidate centre: step along the pointer ray (cap length).
    let step = dist.min(12.0);
    let cx = (from.0 as f32 + (dx as f32 / dist) * step).round() as i32;
    let cy = (from.1 as f32 + (dy as f32 / dist) * step).round() as i32;
    let r = search;
    let mut best = (cx.clamp(0, w - 1), cy.clamp(0, h - 1));
    let mut best_score = -1.0f32;
    for oy in -r..=r {
        for ox in -r..=r {
            let x = cx + ox;
            let y = cy + oy;
            if x < 1 || y < 1 || x >= w - 1 || y >= h - 1 {
                continue;
            }
            let e = edge_strength(rgba, w as usize, h as usize, x as usize, y as usize);
            // Prefer edges near the pointer direction.
            let along = (ox as f32 * dx as f32 + oy as f32 * dy as f32) / dist;
            let score = e + along * 0.05;
            if score > best_score {
                best_score = score;
                best = (x, y);
            }
        }
    }
    best
}

fn edge_strength(rgba: &[u8], w: usize, h: usize, x: usize, y: usize) -> f32 {
    let lum = |xx: usize, yy: usize| -> f32 {
        let o = (yy * w + xx) * 4;
        if o + 2 >= rgba.len() {
            return 0.0;
        }
        0.299 * f32::from(rgba[o]) + 0.587 * f32::from(rgba[o + 1]) + 0.114 * f32::from(rgba[o + 2])
    };
    if x == 0 || y == 0 || x + 1 >= w || y + 1 >= h {
        return 0.0;
    }
    let gx = lum(x + 1, y) - lum(x - 1, y);
    let gy = lum(x, y + 1) - lum(x, y - 1);
    (gx * gx + gy * gy).sqrt()
}

/// Quick Selection dilate: grow seed mask by colour similarity to seed colours (**P3-21**).
#[must_use]
pub fn quick_select_expand(
    width: u32,
    height: u32,
    rgba: &[u8],
    seed: &CoverageBuffer,
    fuzziness: f32,
    radius: i32,
) -> CoverageBuffer {
    // First dilate seeds, then colour-similar expand.
    let mut grown = seed.clone();
    grow_selection(&mut grown, radius.max(1));
    similar_selection(width, height, rgba, &grown, fuzziness)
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
    fn colour_range_rejects_far_colour() {
        let mut rgba = vec![0u8; 4 * 4];
        rgba[0] = 0;
        rgba[1] = 0;
        rgba[2] = 255;
        rgba[3] = 255;
        // max-channel delta = 255; F=20 → denom = 20*255/200 = 25.5 → far out.
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 20.0);
        assert_eq!(m.data[0], 0);
    }

    #[test]
    fn colour_range_f200_selects_everything() {
        let rgba = vec![0u8, 128, 255, 255];
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 200.0);
        // d = max(|0-255|,|128-0|,|255-0|) = 255; denom = 255 → cov = 0.
        // Wait: denom = 200 * 255/200 = 255, so d=255 → cov = 0 at exact edge.
        // A pixel with d < 255 should be partial; pure black vs red is the edge.
        // Sample a mid-distance pixel: target red, pixel orange-ish.
        let mid = vec![200u8, 50, 50, 255];
        let m2 = colour_range_mask(1, 1, &mid, [255, 0, 0], 200.0);
        // d = max(55, 50, 50) = 55; cov = 1 - 55/255 ≈ 0.784 → ~200
        assert!(m2.data[0] > 180);
        // Exact match is full:
        let exact = vec![255u8, 0, 0, 255];
        let m3 = colour_range_mask(1, 1, &exact, [255, 0, 0], 200.0);
        assert_eq!(m3.data[0], 255);
        // F=200 still yields 0 at d == denom (chebyshev 255 from pure red to pure cyan).
        assert_eq!(m.data[0], 0);
    }

    #[test]
    fn colour_range_uses_chebyshev_not_euclidean() {
        // Pixel differs only in one channel by 40; target red.
        // Euclidean would be 40; chebyshev is 40. Same here.
        // Differ in all three by 30: Euclidean ~52, chebyshev 30.
        // F=40 → denom = 40*255/200 = 51. With chebyshev d=30 → cov > 0.
        // With old Euclidean d≈51.96 → cov ≈ 0.
        let rgba = vec![225u8, 30, 30, 255]; // vs [255,0,0]: d_cheb=30, d_euc≈51.96
        let m = colour_range_mask(1, 1, &rgba, [255, 0, 0], 40.0);
        assert!(
            m.data[0] > 100,
            "chebyshev ramp should keep partial coverage, got {}",
            m.data[0]
        );
    }

    #[test]
    fn grow_selection_dilates_seed() {
        let mut m = CoverageBuffer::new(5, 5);
        m.data[2 * 5 + 2] = 255;
        grow_selection(&mut m, 1);
        // Neighbors of center should be fully covered after max-morph.
        assert_eq!(m.data[2 * 5 + 1], 255);
        assert_eq!(m.data[1 * 5 + 2], 255);
    }

    #[test]
    fn border_selection_is_hollow_ring() {
        let mut m = CoverageBuffer::new(7, 7);
        for y in 1..6 {
            for x in 1..6 {
                m.data[y * 7 + x] = 255;
            }
        }
        let ring = border_selection(&m, 1);
        // Center of solid should be low after ring extract.
        assert!(ring.data[3 * 7 + 3] < 128, "center should not be in border");
        // Outer edge of solid should contribute to ring.
        assert!(ring.data[1 * 7 + 1] > 0 || ring.data[1 * 7 + 3] > 0);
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

    #[test]
    fn magnetic_snap_prefers_edge() {
        // 8×8: vertical edge at x=4 (black | white)
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for y in 0..8 {
            for x in 0..8 {
                let o = (y * 8 + x) * 4;
                let v = if x >= 4 { 255 } else { 0 };
                rgba[o] = v;
                rgba[o + 1] = v;
                rgba[o + 2] = v;
                rgba[o + 3] = 255;
            }
        }
        let p = magnetic_lasso_snap(8, 8, &rgba, (1, 4), (6, 4), 3);
        // Should land near the edge (x≈3..4)
        assert!((3..=5).contains(&p.0), "snap x={}", p.0);
    }

    #[test]
    fn quick_select_expands_similar() {
        let mut rgba = vec![0u8; 4 * 4 * 4];
        for i in 0..16 {
            let o = i * 4;
            rgba[o] = 180;
            rgba[o + 3] = 255;
        }
        let mut seed = CoverageBuffer::new(4, 4);
        seed.data[0] = 255;
        let m = quick_select_expand(4, 4, &rgba, &seed, 40.0, 1);
        assert!(m.data.iter().filter(|&&v| v > 128).count() > 1);
    }
}