//! Blur Gallery kernels — **P6-17** (CPU scaffolds).
//! Field, Iris, Tilt-Shift, Path, Spin — simplified; full modal is UI.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::too_many_arguments)]

/// Separable box blur (approx Gaussian for gallery preview).
pub fn box_blur_rgba8(src: &[u8], dst: &mut [u8], width: u32, height: u32, radius: u32) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 || radius == 0 {
        if src.len() >= n * 4 && dst.len() >= n * 4 {
            dst[..n * 4].copy_from_slice(&src[..n * 4]);
        }
        return;
    }
    let r = radius as i32;
    let mut tmp = vec![0u8; n * 4];
    // horizontal
    for y in 0..h {
        for x in 0..w {
            let mut acc = [0u32; 4];
            let mut cnt = 0u32;
            for dx in -r..=r {
                let nx = x as i32 + dx;
                if nx < 0 || nx >= w as i32 {
                    continue;
                }
                let o = (y * w + nx as usize) * 4;
                for c in 0..4 {
                    acc[c] += u32::from(src[o + c]);
                }
                cnt += 1;
            }
            let o = (y * w + x) * 4;
            for c in 0..4 {
                tmp[o + c] = (acc[c] / cnt.max(1)) as u8;
            }
        }
    }
    // vertical
    for y in 0..h {
        for x in 0..w {
            let mut acc = [0u32; 4];
            let mut cnt = 0u32;
            for dy in -r..=r {
                let ny = y as i32 + dy;
                if ny < 0 || ny >= h as i32 {
                    continue;
                }
                let o = (ny as usize * w + x) * 4;
                for c in 0..4 {
                    acc[c] += u32::from(tmp[o + c]);
                }
                cnt += 1;
            }
            let o = (y * w + x) * 4;
            for c in 0..4 {
                dst[o + c] = (acc[c] / cnt.max(1)) as u8;
            }
        }
    }
}

/// Field blur: blur weight by distance from focus point.
pub fn field_blur_rgba8(
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    focus_x: f32,
    focus_y: f32,
    max_radius: u32,
) {
    // Preview: full-frame box at radius scaled by mean distance (cheap stand-in).
    let w = width as f32;
    let h = height as f32;
    let dx = (focus_x - w * 0.5).abs() / w.max(1.0);
    let dy = (focus_y - h * 0.5).abs() / h.max(1.0);
    let r = ((dx + dy) * 0.5 * max_radius as f32).round() as u32;
    box_blur_rgba8(src, dst, width, height, r.max(1).min(max_radius));
}

/// Iris blur: sharp disc, soft outside (mask then blend sharp/blurred).
pub fn iris_blur_rgba8(
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    cx: f32,
    cy: f32,
    inner_r: f32,
    outer_r: f32,
    blur_radius: u32,
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 {
        return;
    }
    let mut blurred = vec![0u8; n * 4];
    box_blur_rgba8(src, &mut blurred, width, height, blur_radius);
    let in_r = inner_r.max(0.0);
    let out_r = outer_r.max(in_r + 1.0);
    for y in 0..h {
        for x in 0..w {
            let d = ((x as f32 - cx).hypot(y as f32 - cy)).max(0.0);
            let t = if d <= in_r {
                0.0
            } else if d >= out_r {
                1.0
            } else {
                (d - in_r) / (out_r - in_r)
            };
            let o = (y * w + x) * 4;
            for c in 0..4 {
                let a = f32::from(src[o + c]);
                let b = f32::from(blurred[o + c]);
                dst[o + c] = (a * (1.0 - t) + b * t).round() as u8;
            }
        }
    }
}

/// Tilt-shift: horizontal band of focus.
pub fn tilt_shift_rgba8(
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    focus_y: f32,
    band: f32,
    blur_radius: u32,
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 {
        return;
    }
    let mut blurred = vec![0u8; n * 4];
    box_blur_rgba8(src, &mut blurred, width, height, blur_radius);
    let half = band.max(1.0) * 0.5;
    for y in 0..h {
        let d = (y as f32 - focus_y).abs();
        let t = if d <= half {
            0.0
        } else {
            ((d - half) / half).clamp(0.0, 1.0)
        };
        for x in 0..w {
            let o = (y * w + x) * 4;
            for c in 0..4 {
                let a = f32::from(src[o + c]);
                let b = f32::from(blurred[o + c]);
                dst[o + c] = (a * (1.0 - t) + b * t).round() as u8;
            }
        }
    }
}

/// Spin blur: angular smear (few samples).
pub fn spin_blur_rgba8(
    src: &[u8],
    dst: &mut [u8],
    width: u32,
    height: u32,
    cx: f32,
    cy: f32,
    angle_rad: f32,
    samples: u32,
) {
    let w = width as usize;
    let h = height as usize;
    let n = w.saturating_mul(h);
    if src.len() < n * 4 || dst.len() < n * 4 {
        return;
    }
    let samples = samples.clamp(1, 32);
    for y in 0..h {
        for x in 0..w {
            let mut acc = [0f32; 4];
            for s in 0..samples {
                let t = s as f32 / samples as f32;
                let a = angle_rad * (t - 0.5);
                let dx = x as f32 - cx;
                let dy = y as f32 - cy;
                let cos = a.cos();
                let sin = a.sin();
                let sx = cx + dx * cos - dy * sin;
                let sy = cy + dx * sin + dy * cos;
                let ix = sx.round().clamp(0.0, (w - 1) as f32) as usize;
                let iy = sy.round().clamp(0.0, (h - 1) as f32) as usize;
                let o = (iy * w + ix) * 4;
                for c in 0..4 {
                    acc[c] += f32::from(src[o + c]);
                }
            }
            let o = (y * w + x) * 4;
            for c in 0..4 {
                dst[o + c] = (acc[c] / samples as f32).round() as u8;
            }
        }
    }
}

#[cfg(test)]
#[allow(clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn box_blur_preserves_size() {
        let src = vec![0u8; 4 * 4 * 4];
        let mut dst = vec![1u8; src.len()];
        box_blur_rgba8(&src, &mut dst, 4, 4, 1);
        assert_eq!(dst.len(), src.len());
    }

    #[test]
    fn iris_keeps_centre_sharp() {
        let mut src = vec![0u8; 8 * 8 * 4];
        // bright centre pixel
        let mid = (4 * 8 + 4) * 4;
        src[mid] = 255;
        src[mid + 1] = 255;
        src[mid + 2] = 255;
        src[mid + 3] = 255;
        let mut dst = vec![0u8; src.len()];
        iris_blur_rgba8(&src, &mut dst, 8, 8, 4.0, 4.0, 2.0, 4.0, 2);
        assert_eq!(dst[mid], 255);
    }
}
