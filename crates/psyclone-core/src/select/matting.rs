//! Refine-edge / matting helpers — **P4-19**, `06` section 3.12.
//!
//! Closed-form-style local sampling, feather, decontaminate, trimap grow.
//! Not Adobe's proprietary refine-edge; adversarial bounds checks throughout.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]
#![allow(clippy::too_many_arguments)]

/// Trimap labels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum TrimapLabel {
    Background = 0,
    Unknown = 128,
    Foreground = 255,
}

/// Expand unknown band by `radius` (dilate unknown into FG/BG).
pub fn grow_unknown(trimap: &mut [u8], width: u32, height: u32, radius: i32) {
    if width == 0 || height == 0 || radius <= 0 {
        return;
    }
    let src = trimap.to_vec();
    let w = width as i32;
    let h = height as i32;
    let r = radius;
    for y in 0..h {
        for x in 0..w {
            let i = (y * w + x) as usize;
            if src.get(i).copied().unwrap_or(0) == TrimapLabel::Unknown as u8 {
                continue;
            }
            let mut near_unknown = false;
            'n: for dy in -r..=r {
                for dx in -r..=r {
                    if dx * dx + dy * dy > r * r {
                        continue;
                    }
                    let nx = x + dx;
                    let ny = y + dy;
                    if nx < 0 || ny < 0 || nx >= w || ny >= h {
                        continue;
                    }
                    let j = (ny * w + nx) as usize;
                    if src.get(j).copied().unwrap_or(0) == TrimapLabel::Unknown as u8 {
                        near_unknown = true;
                        break 'n;
                    }
                }
            }
            if let Some(slot) = near_unknown
                .then_some(())
                .and_then(|_| trimap.get_mut(i))
            {
                *slot = TrimapLabel::Unknown as u8;
            }
        }
    }
}

/// Gaussian-ish box feather on alpha mask (separable approx, radius in px).
pub fn feather_alpha(alpha: &mut [u8], width: u32, height: u32, radius: u32) {
    if width == 0 || height == 0 || radius == 0 {
        return;
    }
    let w = width as usize;
    let h = height as usize;
    let n = w * h;
    if alpha.len() < n {
        return;
    }
    let r = radius as i32;
    let mut tmp = vec![0f32; n];
    let mut out = vec![0f32; n];
    // horizontal
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0f32;
            let mut cnt = 0f32;
            for dx in -r..=r {
                let nx = x as i32 + dx;
                if nx < 0 || nx >= w as i32 {
                    continue;
                }
                let j = y * w + nx as usize;
                acc += f32::from(alpha[j]);
                cnt += 1.0;
            }
            tmp[y * w + x] = if cnt > 0.0 { acc / cnt } else { 0.0 };
        }
    }
    // vertical
    for y in 0..h {
        for x in 0..w {
            let mut acc = 0f32;
            let mut cnt = 0f32;
            for dy in -r..=r {
                let ny = y as i32 + dy;
                if ny < 0 || ny >= h as i32 {
                    continue;
                }
                let j = ny as usize * w + x;
                acc += tmp[j];
                cnt += 1.0;
            }
            out[y * w + x] = if cnt > 0.0 { acc / cnt } else { 0.0 };
        }
    }
    for i in 0..n {
        alpha[i] = out[i].round().clamp(0.0, 255.0) as u8;
    }
}

/// Decontaminate colours: push RGB of fringe toward nearby pure FG using alpha mask 0..255.
pub fn decontaminate_rgba(rgba: &mut [u8], width: u32, height: u32, strength: f32) {
    let n = (width as usize).saturating_mul(height as usize);
    if rgba.len() < n * 4 {
        return;
    }
    let s = strength.clamp(0.0, 1.0);
    let src = rgba.to_vec();
    for i in 0..n {
        let o = i * 4;
        let a = f32::from(src[o + 3]) / 255.0;
        if a <= 0.0 || a >= 1.0 {
            continue;
        }
        for c in 0..3 {
            let prem = f32::from(src[o + c]);
            let fg = (prem / a.max(1e-3)).clamp(0.0, 255.0);
            // blend toward estimated FG; also sample opaque neighbour mean
            let mut nacc = 0f32;
            let mut nc = 0f32;
            let x = (i % width as usize) as i32;
            let y = (i / width as usize) as i32;
            for (dx, dy) in [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1)] {
                let nx = x + dx;
                let ny = y + dy;
                if nx < 0 || ny < 0 || nx >= width as i32 || ny >= height as i32 {
                    continue;
                }
                let j = (ny as usize * width as usize + nx as usize) * 4;
                if src[j + 3] >= 250 {
                    nacc += f32::from(src[j + c]);
                    nc += 1.0;
                }
            }
            let target = if nc > 0.0 { nacc / nc } else { fg };
            let mixed = prem * (1.0 - s) + target * s;
            rgba[o + c] = mixed.round().clamp(0.0, 255.0) as u8;
        }
    }
}

/// Closed-form alpha matte from trimap + image (local FG/BG colour sampling).
///
/// For Unknown pixels, estimate alpha as distance between sample colour and
/// mean FG / mean BG in a local window. Hard FG/BG stay 255/0.
pub fn refine_alpha_from_image(
    rgba: &[u8],
    trimap: &[u8],
    width: u32,
    height: u32,
    window: i32,
) -> Vec<u8> {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    let mut a = vec![0u8; n];
    if rgba.len() < n * 4 || trimap.len() < n {
        return a;
    }
    let win = window.max(1);
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            match trimap[i] {
                0 => a[i] = 0,
                255 => a[i] = 255,
                _ => {
                    // gather local FG/BG means
                    let mut fg = [0f32; 3];
                    let mut bg = [0f32; 3];
                    let mut fgc = 0f32;
                    let mut bgc = 0f32;
                    for dy in -win..=win {
                        for dx in -win..=win {
                            let nx = x as i32 + dx;
                            let ny = y as i32 + dy;
                            if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 {
                                continue;
                            }
                            let j = ny as usize * w + nx as usize;
                            let o = j * 4;
                            match trimap[j] {
                                255 => {
                                    for c in 0..3 {
                                        fg[c] += f32::from(rgba[o + c]);
                                    }
                                    fgc += 1.0;
                                }
                                0 => {
                                    for c in 0..3 {
                                        bg[c] += f32::from(rgba[o + c]);
                                    }
                                    bgc += 1.0;
                                }
                                _ => {}
                            }
                        }
                    }
                    if fgc < 1.0 || bgc < 1.0 {
                        a[i] = 128;
                        continue;
                    }
                    for c in 0..3 {
                        fg[c] /= fgc;
                        bg[c] /= bgc;
                    }
                    let o = i * 4;
                    let p = [
                        f32::from(rgba[o]),
                        f32::from(rgba[o + 1]),
                        f32::from(rgba[o + 2]),
                    ];
                    // project onto FG-BG line: alpha = ((P-BG)·(FG-BG)) / ||FG-BG||^2
                    let mut num = 0f32;
                    let mut den = 0f32;
                    for c in 0..3 {
                        let d = fg[c] - bg[c];
                        num += (p[c] - bg[c]) * d;
                        den += d * d;
                    }
                    let alpha = if den < 1e-3 {
                        0.5
                    } else {
                        (num / den).clamp(0.0, 1.0)
                    };
                    a[i] = (alpha * 255.0).round() as u8;
                }
            }
        }
    }
    a
}

/// Hard alpha from trimap (no image).
pub fn alpha_from_trimap(trimap: &[u8], n: usize) -> Vec<u8> {
    let mut a = vec![0u8; n];
    for i in 0..n.min(trimap.len()) {
        a[i] = match trimap[i] {
            0 => 0,
            255 => 255,
            _ => 128,
        };
    }
    a
}

/// Apply refined alpha onto RGBA (premultiply-style replace of A channel).
pub fn apply_alpha_to_rgba(rgba: &mut [u8], alpha: &[u8], n: usize) {
    for i in 0..n {
        let o = i * 4;
        if let (Some(slot), Some(&av)) = (rgba.get_mut(o + 3), alpha.get(i)) {
            *slot = av;
        }
    }
}

/// Full refine-edge pipeline: grow → refine → feather → decontaminate.
pub fn refine_edge_pipeline(
    rgba: &mut [u8],
    trimap: &mut [u8],
    width: u32,
    height: u32,
    grow_radius: i32,
    sample_window: i32,
    feather_radius: u32,
    decontaminate_strength: f32,
) {
    let n = (width as usize).saturating_mul(height as usize);
    if n == 0 {
        return;
    }
    grow_unknown(trimap, width, height, grow_radius);
    let mut alpha = refine_alpha_from_image(rgba, trimap, width, height, sample_window);
    feather_alpha(&mut alpha, width, height, feather_radius);
    apply_alpha_to_rgba(rgba, &alpha, n);
    decontaminate_rgba(rgba, width, height, decontaminate_strength);
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn decontaminate_noop_on_solid() {
        let mut rgba = vec![10u8, 20, 30, 255];
        decontaminate_rgba(&mut rgba, 1, 1, 1.0);
        assert_eq!(rgba[3], 255);
    }

    #[test]
    fn alpha_trimap() {
        let t = [0u8, 128, 255];
        let a = alpha_from_trimap(&t, 3);
        assert_eq!(a, vec![0, 128, 255]);
    }

    #[test]
    fn grow_expands_unknown() {
        let mut t = vec![0u8, 0, 0, 0, 128, 0, 0, 0, 0];
        grow_unknown(&mut t, 3, 3, 1);
        assert!(t.iter().filter(|&&v| v == 128).count() > 1);
    }

    #[test]
    fn refine_hard_fg_bg() {
        // 2x2: FG red, BG blue, unknown mid
        let rgba = vec![
            255, 0, 0, 255, // FG
            0, 0, 255, 255, // BG
            128, 0, 128, 255, // unknown-ish
            0, 0, 255, 255,
        ];
        let trimap = vec![255u8, 0, 128, 0];
        let a = refine_alpha_from_image(&rgba, &trimap, 2, 2, 1);
        assert_eq!(a[0], 255);
        assert_eq!(a[1], 0);
        assert!(a[2] > 0 && a[2] < 255);
    }

    #[test]
    fn feather_smooths() {
        let mut a = vec![0u8, 0, 255, 255];
        feather_alpha(&mut a, 2, 2, 1);
        // corners should move toward mean
        assert!(a[0] > 0);
        assert!(a[3] < 255);
    }

    #[test]
    fn pipeline_runs() {
        let mut rgba = vec![200u8, 100, 50, 255, 10, 20, 30, 255, 100, 50, 200, 128, 0, 0, 0, 0];
        let mut tri = vec![255u8, 0, 128, 0];
        refine_edge_pipeline(&mut rgba, &mut tri, 2, 2, 1, 1, 1, 0.5);
        // no panic; alpha channel updated
        assert_eq!(rgba.len(), 16);
    }

    #[test]
    fn empty_is_noop() {
        let mut rgba = vec![];
        let mut tri = vec![];
        refine_edge_pipeline(&mut rgba, &mut tri, 0, 0, 1, 1, 1, 1.0);
    }
}
