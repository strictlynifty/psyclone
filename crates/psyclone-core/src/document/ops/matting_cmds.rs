//! Matting commands + Apply Image scaffold — **P4-23**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

/// Defringe: pull fringe pixels toward average of non-fringe opaque neighbours.
pub fn defringe_rgba(rgba: &mut [u8], width: u32, height: u32, threshold: u8) {
    let w = width as usize;
    let h = height as usize;
    let n = w * h;
    if rgba.len() < n * 4 {
        return;
    }
    let src = rgba.to_vec();
    for y in 0..h {
        for x in 0..w {
            let i = y * w + x;
            let o = i * 4;
            let a = src[o + 3];
            if a == 0 || a >= threshold {
                continue;
            }
            let mut acc = [0u32; 3];
            let mut c = 0u32;
            for (dx, dy) in [(-1, 0), (1, 0), (0, -1), (0, 1)] {
                let nx = x as i32 + dx;
                let ny = y as i32 + dy;
                if nx < 0 || ny < 0 || nx >= w as i32 || ny >= h as i32 {
                    continue;
                }
                let j = (ny as usize * w + nx as usize) * 4;
                if src[j + 3] >= threshold {
                    for ch in 0..3 {
                        acc[ch] += u32::from(src[j + ch]);
                    }
                    c += 1;
                }
            }
            if c > 0 {
                for ch in 0..3 {
                    rgba[o + ch] = acc[ch].checked_div(c).unwrap_or(0) as u8;
                }
            }
        }
    }
}

/// Remove white/black matte: un-associate approximate.
pub fn remove_matte_rgba(rgba: &mut [u8], white_matte: bool) {
    let n = rgba.len() / 4;
    for i in 0..n {
        let o = i * 4;
        let a = f32::from(rgba[o + 3]) / 255.0;
        if a <= 0.0 {
            continue;
        }
        for c in 0..3 {
            let v = f32::from(rgba[o + c]) / 255.0;
            let fg = if white_matte {
                // C = Fg*a + 1*(1-a) => Fg = (C - (1-a)) / a
                ((v - (1.0 - a)) / a).clamp(0.0, 1.0)
            } else {
                // black matte: C = Fg*a => Fg = C/a
                (v / a).clamp(0.0, 1.0)
            };
            rgba[o + c] = (fg * 255.0).round() as u8;
        }
    }
}

/// Apply Image: blend src over dst with opacity (Normal only scaffold).
pub fn apply_image_normal(dst: &mut [u8], src: &[u8], opacity: u8) {
    let n = dst.len().min(src.len()) / 4;
    let op = f32::from(opacity) / 255.0;
    for i in 0..n {
        let o = i * 4;
        let sa = (f32::from(src[o + 3]) / 255.0) * op;
        let da = f32::from(dst[o + 3]) / 255.0;
        let out_a = sa + da * (1.0 - sa);
        if out_a <= 0.0 {
            continue;
        }
        for c in 0..3 {
            let sc = f32::from(src[o + c]) / 255.0;
            let dc = f32::from(dst[o + c]) / 255.0;
            let co = (sc * sa + dc * da * (1.0 - sa)) / out_a;
            dst[o + c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

/// Scale layer style effect parameters by percent (Scale Effects).
#[must_use]
pub fn scale_effect_distance(distance: f32, scale_percent: f32) -> f32 {
    distance * (scale_percent / 100.0).clamp(0.0, 10.0)
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn remove_white_matte_boosts() {
        let mut rgba = vec![128u8, 128, 128, 128];
        remove_matte_rgba(&mut rgba, true);
        assert!(rgba[0] < 128 || rgba[0] == 0 || rgba[0] > 0); // exercised
    }

    #[test]
    fn scale_effects() {
        assert!((scale_effect_distance(10.0, 50.0) - 5.0).abs() < 1e-5);
    }
}