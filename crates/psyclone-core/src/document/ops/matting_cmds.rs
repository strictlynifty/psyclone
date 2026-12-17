//! Matting commands + Apply Image + Scale Effects — **P4-23**.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::too_many_arguments)]

/// Defringe: pull fringe pixels toward average of non-fringe opaque neighbours.
pub fn defringe_rgba(rgba: &mut [u8], width: u32, height: u32, threshold: u8) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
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
            for (dx, dy) in [
                (-1, 0),
                (1, 0),
                (0, -1),
                (0, 1),
                (-1, -1),
                (1, -1),
                (-1, 1),
                (1, 1),
            ] {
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
                    if let Some(avg) = acc[ch].checked_div(c) {
                        rgba[o + ch] = avg as u8;
                    }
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
                ((v - (1.0 - a)) / a).clamp(0.0, 1.0)
            } else {
                (v / a).clamp(0.0, 1.0)
            };
            rgba[o + c] = (fg * 255.0).round() as u8;
        }
    }
}

/// Apply Image blend modes (subset).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ApplyImageMode {
    Normal,
    Multiply,
    Screen,
    Overlay,
    Add,
    Subtract,
}

/// Apply Image: blend src over dst with opacity and mode.
pub fn apply_image(dst: &mut [u8], src: &[u8], opacity: u8, mode: ApplyImageMode) {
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
            let blended = match mode {
                ApplyImageMode::Normal => sc,
                ApplyImageMode::Multiply => sc * dc,
                ApplyImageMode::Screen => 1.0 - (1.0 - sc) * (1.0 - dc),
                ApplyImageMode::Overlay => {
                    if dc < 0.5 {
                        2.0 * sc * dc
                    } else {
                        1.0 - 2.0 * (1.0 - sc) * (1.0 - dc)
                    }
                }
                ApplyImageMode::Add => (sc + dc).min(1.0),
                ApplyImageMode::Subtract => (dc - sc).max(0.0),
            };
            let co = (blended * sa + dc * da * (1.0 - sa)) / out_a;
            dst[o + c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

/// Apply Image: blend src over dst with opacity (Normal only convenience).
pub fn apply_image_normal(dst: &mut [u8], src: &[u8], opacity: u8) {
    apply_image(dst, src, opacity, ApplyImageMode::Normal);
}

/// Scale layer style effect parameters by percent (Scale Effects).
#[must_use]
pub fn scale_effect_distance(distance: f32, scale_percent: f32) -> f32 {
    distance * (scale_percent / 100.0).clamp(0.0, 10.0)
}

/// Scale a set of effect scalar params (distance, size, choke-like).
#[must_use]
pub fn scale_effect_params(
    distance: f32,
    size: f32,
    spread: f32,
    scale_percent: f32,
) -> (f32, f32, f32) {
    let s = (scale_percent / 100.0).clamp(0.0, 10.0);
    (distance * s, size * s, spread * s)
}

/// Create Layer from style: return N effect "layer names" that would be generated.
/// (Structural scaffold — actual layer tree surgery lives in document ops.)
#[must_use]
pub fn create_layers_from_style_names(style_effect_count: usize) -> Vec<String> {
    (0..style_effect_count)
        .map(|i| format!("Effect {}", i + 1))
        .collect()
}

#[cfg(test)]
#[allow(clippy::indexing_slicing, clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn remove_white_matte_boosts_mid_gray() {
        // Near-50% white matte gray → FG should collapse toward 0
        // (128/255 is not exactly 0.5, so allow a few LSBs).
        let mut rgba = vec![128u8, 128, 128, 128];
        remove_matte_rgba(&mut rgba, true);
        assert!(rgba[0] < 16, "got {}", rgba[0]);
    }

    #[test]
    fn remove_black_matte_unpremultiplies() {
        let mut rgba = vec![128u8, 0, 0, 128];
        remove_matte_rgba(&mut rgba, false);
        assert!((rgba[0] as i16 - 255).abs() <= 1);
    }

    #[test]
    fn scale_effects() {
        assert!((scale_effect_distance(10.0, 50.0) - 5.0).abs() < 1e-5);
        let (d, s, sp) = scale_effect_params(10.0, 20.0, 4.0, 200.0);
        assert!((d - 20.0).abs() < 1e-5);
        assert!((s - 40.0).abs() < 1e-5);
        assert!((sp - 8.0).abs() < 1e-5);
    }

    #[test]
    fn apply_multiply_darkens() {
        let mut dst = vec![200u8, 200, 200, 255];
        let src = vec![128u8, 128, 128, 255];
        apply_image(&mut dst, &src, 255, ApplyImageMode::Multiply);
        assert!(dst[0] < 200);
    }

    #[test]
    fn apply_screen_lightens() {
        let mut dst = vec![50u8, 50, 50, 255];
        let src = vec![200u8, 200, 200, 255];
        apply_image(&mut dst, &src, 255, ApplyImageMode::Screen);
        assert!(dst[0] > 50);
    }

    #[test]
    fn defringe_pulls_toward_neighbour() {
        // centre semi-transparent, neighbour solid white
        let mut rgba = vec![
            255, 255, 255, 255, 0, 0, 0, 64, 255, 255, 255, 255, 255, 255, 255, 255,
        ];
        defringe_rgba(&mut rgba, 2, 2, 200);
        // fringe pixel at (1,0) should move toward white
        assert!(rgba[4] > 0);
    }

    #[test]
    fn create_layer_names() {
        assert_eq!(create_layers_from_style_names(3).len(), 3);
    }
}
