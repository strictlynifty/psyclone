//! MVP filter kernels — **P2-13**.
//!
//! Gaussian Blur (box approx), Add Noise (deterministic), Unsharp Mask, High Pass.
#![allow(clippy::indexing_slicing)] // pixel loops after buffer-size check

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum KernelId {
    GaussianBlur,
    AddNoise,
    UnsharpMask,
    HighPass,
}

pub fn dispatch_rgba8(
    id: KernelId,
    params: &serde_json::Value,
    width: u32,
    height: u32,
    src: &[u8],
    dst: &mut [u8],
) -> Result<(), String> {
    let n = (width as usize) * (height as usize) * 4;
    if src.len() < n || dst.len() < n {
        return Err("buffer too small".into());
    }
    match id {
        KernelId::GaussianBlur => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            box_blur_rgba8(width, height, src, dst, radius.max(0));
        }
        KernelId::AddNoise => {
            let amount = params.get("amount").and_then(|v| v.as_f64()).unwrap_or(0.1) as f32;
            let seed = params.get("seed").and_then(|v| v.as_u64()).unwrap_or(1) as u32;
            add_noise_rgba8(width, height, src, dst, amount, seed);
        }
        KernelId::UnsharpMask => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            let amount = params.get("amount").and_then(|v| v.as_f64()).unwrap_or(0.5) as f32;
            unsharp_rgba8(width, height, src, dst, radius.max(0), amount);
        }
        KernelId::HighPass => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(2.0) as i32;
            high_pass_rgba8(width, height, src, dst, radius.max(0));
        }
    }
    Ok(())
}

fn box_blur_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32) {
    if radius == 0 {
        let n = src.len().min(dst.len());
        dst[..n].copy_from_slice(&src[..n]);
        return;
    }
    // Separable two-pass box blur (approx Gaussian for small r).
    let mut tmp = vec![0u8; src.len()];
    blur_axis(w, h, src, &mut tmp, radius, true);
    blur_axis(w, h, &tmp, dst, radius, false);
}

fn blur_axis(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, horizontal: bool) {
    let w = w as i32;
    let h = h as i32;
    let r = radius;
    for y in 0..h {
        for x in 0..w {
            let mut acc = [0u32; 4];
            let mut count = 0u32;
            for d in -r..=r {
                let (sx, sy) = if horizontal {
                    ((x + d).clamp(0, w - 1), y)
                } else {
                    (x, (y + d).clamp(0, h - 1))
                };
                let i = ((sy * w + sx) * 4) as usize;
                for c in 0..4 {
                    acc[c] += u32::from(src[i + c]);
                }
                count += 1;
            }
            let i = ((y * w + x) * 4) as usize;
            for c in 0..4 {
                dst[i + c] = (acc[c] / count) as u8;
            }
        }
    }
}

fn add_noise_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], amount: f32, seed: u32) {
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let mut hsh = seed
            ^ ((i as u32).wrapping_mul(0x9E37_79B9))
            ^ ((i as u32) >> 16);
        hsh ^= hsh << 13;
        hsh ^= hsh >> 17;
        hsh ^= hsh << 5;
        let noise = (hsh as f32 / u32::MAX as f32) * 2.0 - 1.0;
        let o = i * 4;
        for c in 0..3 {
            let v = f32::from(src[o + c]) + noise * amount * 255.0;
            dst[o + c] = v.clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

fn unsharp_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, amount: f32) {
    let mut blur = vec![0u8; src.len()];
    box_blur_rgba8(w, h, src, &mut blur, radius);
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let s = f32::from(src[o + c]);
            let b = f32::from(blur[o + c]);
            let v = s + (s - b) * amount;
            dst[o + c] = v.clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

fn high_pass_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32) {
    let mut blur = vec![0u8; src.len()];
    box_blur_rgba8(w, h, src, &mut blur, radius);
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let v = 128.0 + f32::from(src[o + c]) - f32::from(blur[o + c]);
            dst[o + c] = v.clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn noise_is_deterministic() {
        let w = 4u32;
        let h = 4u32;
        let src = vec![128u8; (w * h * 4) as usize];
        let mut a = vec![0u8; src.len()];
        let mut b = vec![0u8; src.len()];
        let p = serde_json::json!({"amount": 0.2, "seed": 42});
        dispatch_rgba8(KernelId::AddNoise, &p, w, h, &src, &mut a).unwrap();
        dispatch_rgba8(KernelId::AddNoise, &p, w, h, &src, &mut b).unwrap();
        assert_eq!(a, b);
    }

    #[test]
    fn blur_preserves_alpha_length() {
        let w = 3u32;
        let h = 3u32;
        let src = vec![255u8; (w * h * 4) as usize];
        let mut dst = vec![0u8; src.len()];
        let p = serde_json::json!({"radius": 1});
        dispatch_rgba8(KernelId::GaussianBlur, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst.len(), src.len());
    }
}