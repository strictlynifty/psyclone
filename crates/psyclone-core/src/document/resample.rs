//! Resamplers — **P2-28**, `01` §1.
//!
//! Nearest, Bilinear, Bicubic on tightly packed RGBA8.

#![allow(missing_docs, clippy::indexing_slicing)]

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ResampleMode {
    Nearest,
    Bilinear,
    Bicubic,
}

/// Resize RGBA8 image.
pub fn resize_rgba8(
    src_w: u32,
    src_h: u32,
    src: &[u8],
    dst_w: u32,
    dst_h: u32,
    mode: ResampleMode,
) -> Result<Vec<u8>, String> {
    let need = (src_w as usize) * (src_h as usize) * 4;
    if src.len() < need {
        return Err("src too small".into());
    }
    if dst_w == 0 || dst_h == 0 {
        return Err("empty destination".into());
    }
    let mut dst = vec![0u8; (dst_w as usize) * (dst_h as usize) * 4];
    let sx = src_w as f32 / dst_w as f32;
    let sy = src_h as f32 / dst_h as f32;
    for y in 0..dst_h {
        for x in 0..dst_w {
            let (r, g, b, a) = match mode {
                ResampleMode::Nearest => {
                    let ix = ((x as f32 + 0.5) * sx).floor() as i32;
                    let iy = ((y as f32 + 0.5) * sy).floor() as i32;
                    sample_nearest(src_w, src_h, src, ix, iy)
                }
                ResampleMode::Bilinear => {
                    let fx = (x as f32 + 0.5) * sx - 0.5;
                    let fy = (y as f32 + 0.5) * sy - 0.5;
                    sample_bilinear(src_w, src_h, src, fx, fy)
                }
                ResampleMode::Bicubic => {
                    let fx = (x as f32 + 0.5) * sx - 0.5;
                    let fy = (y as f32 + 0.5) * sy - 0.5;
                    sample_bicubic(src_w, src_h, src, fx, fy)
                }
            };
            let o = ((y * dst_w + x) * 4) as usize;
            dst[o] = r;
            dst[o + 1] = g;
            dst[o + 2] = b;
            dst[o + 3] = a;
        }
    }
    Ok(dst)
}

fn sample_nearest(w: u32, h: u32, src: &[u8], x: i32, y: i32) -> (u8, u8, u8, u8) {
    let x = x.clamp(0, w as i32 - 1) as u32;
    let y = y.clamp(0, h as i32 - 1) as u32;
    let i = ((y * w + x) * 4) as usize;
    (src[i], src[i + 1], src[i + 2], src[i + 3])
}

fn sample_bilinear(w: u32, h: u32, src: &[u8], fx: f32, fy: f32) -> (u8, u8, u8, u8) {
    let x0 = fx.floor() as i32;
    let y0 = fy.floor() as i32;
    let tx = fx - x0 as f32;
    let ty = fy - y0 as f32;
    let mut acc = [0f32; 4];
    for j in 0..2 {
        for i in 0..2 {
            let (r, g, b, a) = sample_nearest(w, h, src, x0 + i, y0 + j);
            let wx = if i == 0 { 1.0 - tx } else { tx };
            let wy = if j == 0 { 1.0 - ty } else { ty };
            let wgt = wx * wy;
            acc[0] += f32::from(r) * wgt;
            acc[1] += f32::from(g) * wgt;
            acc[2] += f32::from(b) * wgt;
            acc[3] += f32::from(a) * wgt;
        }
    }
    (
        acc[0].round().clamp(0.0, 255.0) as u8,
        acc[1].round().clamp(0.0, 255.0) as u8,
        acc[2].round().clamp(0.0, 255.0) as u8,
        acc[3].round().clamp(0.0, 255.0) as u8,
    )
}

fn cubic(t: f32) -> f32 {
    let a = -0.5f32;
    let t = t.abs();
    if t <= 1.0 {
        (a + 2.0) * t * t * t - (a + 3.0) * t * t + 1.0
    } else if t < 2.0 {
        a * t * t * t - 5.0 * a * t * t + 8.0 * a * t - 4.0 * a
    } else {
        0.0
    }
}

fn sample_bicubic(w: u32, h: u32, src: &[u8], fx: f32, fy: f32) -> (u8, u8, u8, u8) {
    let x = fx.floor() as i32;
    let y = fy.floor() as i32;
    let tx = fx - x as f32;
    let ty = fy - y as f32;
    let mut acc = [0f32; 4];
    let mut wsum = 0f32;
    for j in -1..=2 {
        for i in -1..=2 {
            let (r, g, b, a) = sample_nearest(w, h, src, x + i, y + j);
            let wgt = cubic(i as f32 - tx) * cubic(j as f32 - ty);
            acc[0] += f32::from(r) * wgt;
            acc[1] += f32::from(g) * wgt;
            acc[2] += f32::from(b) * wgt;
            acc[3] += f32::from(a) * wgt;
            wsum += wgt;
        }
    }
    let inv = if wsum.abs() > 1e-6 { 1.0 / wsum } else { 1.0 };
    (
        (acc[0] * inv).round().clamp(0.0, 255.0) as u8,
        (acc[1] * inv).round().clamp(0.0, 255.0) as u8,
        (acc[2] * inv).round().clamp(0.0, 255.0) as u8,
        (acc[3] * inv).round().clamp(0.0, 255.0) as u8,
    )
}

/// Rotate 90° CW RGBA8.
pub fn rotate90_cw_rgba8(w: u32, h: u32, src: &[u8]) -> Result<(u32, u32, Vec<u8>), String> {
    let need = (w as usize) * (h as usize) * 4;
    if src.len() < need {
        return Err("src too small".into());
    }
    let mut dst = vec![0u8; need];
    for y in 0..h {
        for x in 0..w {
            let si = ((y * w + x) * 4) as usize;
            let nx = h - 1 - y;
            let ny = x;
            let di = ((ny * h + nx) * 4) as usize;
            dst[di..di + 4].copy_from_slice(&src[si..si + 4]);
        }
    }
    Ok((h, w, dst))
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn nearest_2x_upscales() {
        let src = [
            255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
        ];
        let out = resize_rgba8(2, 2, &src, 4, 4, ResampleMode::Nearest).unwrap();
        assert_eq!(out.len(), 4 * 4 * 4);
        assert_eq!(out[0], 255);
    }

    #[test]
    fn rotate90_swaps_dims() {
        let src = vec![1u8; 2 * 3 * 4];
        let (w, h, _) = rotate90_cw_rgba8(2, 3, &src).unwrap();
        assert_eq!((w, h), (3, 2));
    }
}
