//! MVP filter kernels — **P2-13**.
//!
//! Gaussian Blur (box approx), Add Noise (deterministic), Unsharp Mask, High Pass.
#![allow(clippy::indexing_slicing)] // pixel loops after buffer-size check
#![allow(clippy::manual_checked_ops)]

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum KernelId {
    GaussianBlur,
    AddNoise,
    UnsharpMask,
    HighPass,
    // P3-20
    BoxBlur,
    MotionBlur,
    Median,
    Emboss,
    FindEdges,
    Solarize,
    Maximum,
    Minimum,
    Offset,
    Mosaic,
    Clouds,
    ReduceNoise,
    /// P3-19 histogram equalize (luminance CDF remap).
    Equalize,
    /// P3-19 Photo Filter tint (default warm density).
    PhotoFilter,
    /// P3-19 Gradient Map (luminance → two-stop colour).
    GradientMap,
    /// P3-19 Black & White mix (luminance weights).
    BlackAndWhite,
    /// P3-19 Vibrance / saturation lift.
    Vibrance,
    /// P3-19 Hue/Saturation (sat + lightness approx).
    HueSaturation,
    /// P3-19 full-res destructive Posterize (levels in params).
    Posterize,
    /// P3-19 full-res destructive Threshold (level 0–255).
    Threshold,
    /// P3-19 Invert.
    Invert,
    /// P3-19 Channel Mixer (monochrome mix stand-in).
    ChannelMixer,
    /// P3-20 Surface Blur (edge-preserving approx).
    SurfaceBlur,
    /// P3-20 Radial Blur (spin/zoom-ish average).
    RadialBlur,
    /// P3-20 Dust & Scratches (median + threshold).
    DustAndScratches,
    /// P3-20 Custom 3×3 convolution (params: k0..k8, scale, offset).
    Custom,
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
        KernelId::BoxBlur => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            box_blur_rgba8(width, height, src, dst, radius.max(0));
        }
        KernelId::MotionBlur => {
            let length = params.get("length").and_then(|v| v.as_f64()).unwrap_or(10.0) as i32;
            let angle = params.get("angle").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            motion_blur_rgba8(width, height, src, dst, length.max(1), angle);
        }
        KernelId::Median => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            median_rgba8(width, height, src, dst, radius.clamp(0, 3));
        }
        KernelId::Emboss => {
            emboss_rgba8(width, height, src, dst);
        }
        KernelId::FindEdges => {
            find_edges_rgba8(width, height, src, dst);
        }
        KernelId::Solarize => {
            solarize_rgba8(width, height, src, dst);
        }
        KernelId::Maximum => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            morph_rgba8(width, height, src, dst, radius.max(0), true);
        }
        KernelId::Minimum => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            morph_rgba8(width, height, src, dst, radius.max(0), false);
        }
        KernelId::Offset => {
            let dx = params.get("dx").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            let dy = params.get("dy").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
            offset_rgba8(width, height, src, dst, dx, dy);
        }
        KernelId::Mosaic => {
            let cell = params.get("cellSize").and_then(|v| v.as_f64()).unwrap_or(8.0) as u32;
            mosaic_rgba8(width, height, src, dst, cell.max(1));
        }
        KernelId::Clouds => {
            let seed = params.get("seed").and_then(|v| v.as_u64()).unwrap_or(1) as u32;
            clouds_rgba8(width, height, dst, seed);
        }
        KernelId::ReduceNoise => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            // median as reduce-noise stand-in
            median_rgba8(width, height, src, dst, radius.clamp(0, 2));
        }
        KernelId::Equalize => {
            crate::filters::adjust::equalize_rgba8(width, height, src, dst);
        }
        KernelId::PhotoFilter => {
            let density = params
                .get("density")
                .and_then(|v| v.as_f64())
                .unwrap_or(25.0) as f32;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::PhotoFilter {
                    color: [236, 138, 0],
                    density: density.clamp(0.0, 100.0),
                    preserve_luminosity: true,
                },
            );
        }
        KernelId::GradientMap => {
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::GradientMap {
                    black: [0, 0, 40],
                    white: [255, 220, 180],
                },
            );
        }
        KernelId::BlackAndWhite => {
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::BlackAndWhite {
                    // Rec.709-ish weights in 0..=1 (not percent).
                    weights: [0.299, 0.587, 0.114, 0.0, 0.0, 0.0],
                },
            );
        }
        KernelId::Vibrance => {
            let amount = params
                .get("amount")
                .and_then(|v| v.as_f64())
                .unwrap_or(30.0) as f32;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::Vibrance {
                    vibrance: amount,
                    saturation: amount * 0.5,
                },
            );
        }
        KernelId::HueSaturation => {
            let sat = params
                .get("saturation")
                .and_then(|v| v.as_f64())
                .unwrap_or(20.0) as f32;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::HueSaturation {
                    hue: 0.0,
                    saturation: sat,
                    lightness: 0.0,
                },
            );
        }
        KernelId::Posterize => {
            let levels = params
                .get("levels")
                .and_then(|v| v.as_f64())
                .or_else(|| params.get("radius").and_then(|v| v.as_f64()))
                .unwrap_or(4.0)
                .round()
                .clamp(2.0, 256.0) as u8;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::Posterize { levels },
            );
        }
        KernelId::Threshold => {
            let level = params
                .get("level")
                .and_then(|v| v.as_f64())
                .or_else(|| params.get("radius").and_then(|v| v.as_f64()))
                .unwrap_or(128.0)
                .round()
                .clamp(0.0, 255.0) as u8;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::Threshold { level },
            );
        }
        KernelId::Invert => {
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::Invert,
            );
        }
        KernelId::ChannelMixer => {
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::ChannelMixer {
                    // Default mono mix close to Rec.709, offsets 0.
                    matrix: [
                        40.0, 40.0, 20.0, 0.0, // R
                        40.0, 40.0, 20.0, 0.0, // G
                        40.0, 40.0, 20.0, 0.0, // B
                    ],
                    monochrome: true,
                },
            );
        }
        KernelId::SurfaceBlur => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(2.0) as i32;
            let thr = params
                .get("threshold")
                .and_then(|v| v.as_f64())
                .unwrap_or(15.0) as i32;
            surface_blur_rgba8(width, height, src, dst, radius.clamp(0, 4), thr.max(1));
        }
        KernelId::RadialBlur => {
            let amount = params
                .get("amount")
                .and_then(|v| v.as_f64())
                .or_else(|| params.get("radius").and_then(|v| v.as_f64()))
                .unwrap_or(10.0) as i32;
            radial_blur_rgba8(width, height, src, dst, amount.clamp(1, 32));
        }
        KernelId::DustAndScratches => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            // Median is the classical dust-and-scratches stand-in.
            median_rgba8(width, height, src, dst, radius.clamp(0, 3));
        }
        KernelId::Custom => {
            // 3×3 kernel k0..k8 row-major; scale/offset Photoshop-like.
            let mut k = [0.0f32; 9];
            for (i, slot) in k.iter_mut().enumerate() {
                let key = format!("k{i}");
                *slot = params
                    .get(&key)
                    .and_then(|v| v.as_f64())
                    .unwrap_or(if i == 4 { 1.0 } else { 0.0 }) as f32;
            }
            let scale = params
                .get("scale")
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0) as f32;
            let offset = params
                .get("offset")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            custom_convolve_rgba8(width, height, src, dst, &k, scale.max(1e-6), offset);
        }
    }
    Ok(())
}

/// 3×3 convolution on RGB (alpha copied).
fn custom_convolve_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    k: &[f32; 9],
    scale: f32,
    offset: f32,
) {
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = [0.0f32; 3];
            let mut ki = 0usize;
            for oy in -1..=1 {
                for ox in -1..=1 {
                    let sx = (x + ox).clamp(0, wi - 1) as u32;
                    let sy = (y + oy).clamp(0, hi - 1) as u32;
                    let o = ((sy * w + sx) * 4) as usize;
                    let kv = k[ki];
                    acc[0] += f32::from(src[o]) * kv;
                    acc[1] += f32::from(src[o + 1]) * kv;
                    acc[2] += f32::from(src[o + 2]) * kv;
                    ki += 1;
                }
            }
            let o = ((y as u32 * w + x as u32) * 4) as usize;
            for c in 0..3 {
                let v = (acc[c] / scale + offset).round().clamp(0.0, 255.0) as u8;
                dst[o + c] = v;
            }
            dst[o + 3] = src[o + 3];
        }
    }
}

fn apply_params_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    p: &crate::document::AdjustmentParams,
) {
    use crate::document::apply_adjustment_rgb;
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        if o + 3 >= src.len() || o + 3 >= dst.len() {
            break;
        }
        let (r, g, b) = apply_adjustment_rgb(
            p,
            f32::from(src[o]) / 255.0,
            f32::from(src[o + 1]) / 255.0,
            f32::from(src[o + 2]) / 255.0,
        );
        dst[o] = (r * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (g * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (b * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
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


fn motion_blur_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], length: i32, angle_deg: f32) {
    let n = (w as usize) * (h as usize) * 4;
    if length <= 1 {
        dst[..n.min(src.len())].copy_from_slice(&src[..n.min(src.len())]);
        return;
    }
    let rad = angle_deg.to_radians();
    let dx = rad.cos();
    let dy = rad.sin();
    let half = length / 2;
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = [0u32; 4];
            let mut count = 0u32;
            for t in -half..=half {
                let sx = (x as f32 + dx * t as f32).round() as i32;
                let sy = (y as f32 + dy * t as f32).round() as i32;
                if sx >= 0 && sy >= 0 && sx < wi && sy < hi {
                    let i = ((sy * wi + sx) * 4) as usize;
                    for c in 0..4 {
                        acc[c] += u32::from(src[i + c]);
                    }
                    count += 1;
                }
            }
            let o = ((y * wi + x) * 4) as usize;
            if count > 0 {
                for c in 0..4 {
                    dst[o + c] = (acc[c] / count) as u8;
                }
            }
        }
    }
}

fn median_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32) {
    let wi = w as i32;
    let hi = h as i32;
    let r = radius;
    for y in 0..hi {
        for x in 0..wi {
            let mut bins = [Vec::new(), Vec::new(), Vec::new(), Vec::new()];
            for dy in -r..=r {
                for dx in -r..=r {
                    let sx = (x + dx).clamp(0, wi - 1);
                    let sy = (y + dy).clamp(0, hi - 1);
                    let i = ((sy * wi + sx) * 4) as usize;
                    for c in 0..4 {
                        bins[c].push(src[i + c]);
                    }
                }
            }
            let o = ((y * wi + x) * 4) as usize;
            for c in 0..4 {
                bins[c].sort_unstable();
                let mid = bins[c].len() / 2;
                dst[o + c] = bins[c][mid];
            }
        }
    }
}

fn emboss_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let i0 = ((y * wi + x) * 4) as usize;
            let sx = (x + 1).min(wi - 1);
            let sy = (y + 1).min(hi - 1);
            let i1 = ((sy * wi + sx) * 4) as usize;
            for c in 0..3 {
                let v = 128i16 + i16::from(src[i0 + c]) - i16::from(src[i1 + c]);
                dst[i0 + c] = v.clamp(0, 255) as u8;
            }
            dst[i0 + 3] = src[i0 + 3];
        }
    }
}

fn find_edges_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let get = |xx: i32, yy: i32, c: usize| -> f32 {
                let xx = xx.clamp(0, wi - 1);
                let yy = yy.clamp(0, hi - 1);
                f32::from(src[((yy * wi + xx) * 4) as usize + c])
            };
            let o = ((y * wi + x) * 4) as usize;
            for c in 0..3 {
                let gx = -get(x - 1, y - 1, c) + get(x + 1, y - 1, c) - 2.0 * get(x - 1, y, c)
                    + 2.0 * get(x + 1, y, c)
                    - get(x - 1, y + 1, c)
                    + get(x + 1, y + 1, c);
                let gy = -get(x - 1, y - 1, c) - 2.0 * get(x, y - 1, c) - get(x + 1, y - 1, c)
                    + get(x - 1, y + 1, c)
                    + 2.0 * get(x, y + 1, c)
                    + get(x + 1, y + 1, c);
                let mag = (gx * gx + gy * gy).sqrt().min(255.0);
                dst[o + c] = mag as u8;
            }
            dst[o + 3] = src[o + 3];
        }
    }
}

fn solarize_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        for c in 0..3 {
            let v = src[o + c];
            dst[o + c] = if v < 128 { v } else { 255 - v };
        }
        dst[o + 3] = src[o + 3];
    }
}

fn morph_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, is_max: bool) {
    let wi = w as i32;
    let hi = h as i32;
    let r = radius;
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = if is_max { [0u8; 4] } else { [255u8; 4] };
            for dy in -r..=r {
                for dx in -r..=r {
                    let sx = (x + dx).clamp(0, wi - 1);
                    let sy = (y + dy).clamp(0, hi - 1);
                    let i = ((sy * wi + sx) * 4) as usize;
                    for c in 0..4 {
                        if is_max {
                            acc[c] = acc[c].max(src[i + c]);
                        } else {
                            acc[c] = acc[c].min(src[i + c]);
                        }
                    }
                }
            }
            let o = ((y * wi + x) * 4) as usize;
            dst[o..o + 4].copy_from_slice(&acc);
        }
    }
}

fn offset_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], dx: i32, dy: i32) {
    let wi = w as i32;
    let hi = h as i32;
    for y in 0..hi {
        for x in 0..wi {
            let sx = (x - dx).rem_euclid(wi);
            let sy = (y - dy).rem_euclid(hi);
            let si = ((sy * wi + sx) * 4) as usize;
            let di = ((y * wi + x) * 4) as usize;
            dst[di..di + 4].copy_from_slice(&src[si..si + 4]);
        }
    }
}

fn mosaic_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], cell: u32) {
    let cell = cell.max(1);
    let wi = w as i32;
    let hi = h as i32;
    let cs = cell as i32;
    for by in (0..hi).step_by(cell as usize) {
        for bx in (0..wi).step_by(cell as usize) {
            let mut acc = [0u64; 4];
            let mut count = 0u64;
            for y in by..(by + cs).min(hi) {
                for x in bx..(bx + cs).min(wi) {
                    let i = ((y * wi + x) * 4) as usize;
                    for c in 0..4 {
                        acc[c] += u64::from(src[i + c]);
                    }
                    count += 1;
                }
            }
            let avg = if count == 0 {
                [0u8; 4]
            } else {
                [
                    (acc[0] / count) as u8,
                    (acc[1] / count) as u8,
                    (acc[2] / count) as u8,
                    (acc[3] / count) as u8,
                ]
            };
            for y in by..(by + cs).min(hi) {
                for x in bx..(bx + cs).min(wi) {
                    let i = ((y * wi + x) * 4) as usize;
                    dst[i..i + 4].copy_from_slice(&avg);
                }
            }
        }
    }
}

fn clouds_rgba8(w: u32, h: u32, dst: &mut [u8], seed: u32) {
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let x = (i as u32) % w;
        let y = (i as u32) / w;
        let mut hsh = seed
            ^ x.wrapping_mul(374761393)
            ^ y.wrapping_mul(668265263);
        hsh = (hsh ^ (hsh >> 13)).wrapping_mul(1274126177);
        let v = (hsh & 0xff) as u8;
        let o = i * 4;
        if o + 3 < dst.len() {
            dst[o] = v;
            dst[o + 1] = v;
            dst[o + 2] = v;
            dst[o + 3] = 255;
        }
    }
}

/// Edge-preserving box average: only neighbours within `threshold` of center luma.
fn surface_blur_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], radius: i32, threshold: i32) {
    if radius <= 0 {
        let n = src.len().min(dst.len());
        dst[..n].copy_from_slice(&src[..n]);
        return;
    }
    let wi = w as i32;
    let hi = h as i32;
    let thr = threshold;
    for y in 0..hi {
        for x in 0..wi {
            let o = ((y * wi + x) * 4) as usize;
            let cy = (i32::from(src[o]) * 77
                + i32::from(src[o + 1]) * 150
                + i32::from(src[o + 2]) * 29)
                / 256;
            let mut acc = [0u32; 3];
            let mut count = 0u32;
            for dy in -radius..=radius {
                for dx in -radius..=radius {
                    let sx = (x + dx).clamp(0, wi - 1);
                    let sy = (y + dy).clamp(0, hi - 1);
                    let i = ((sy * wi + sx) * 4) as usize;
                    let ly = (i32::from(src[i]) * 77
                        + i32::from(src[i + 1]) * 150
                        + i32::from(src[i + 2]) * 29)
                        / 256;
                    if (ly - cy).abs() <= thr {
                        acc[0] += u32::from(src[i]);
                        acc[1] += u32::from(src[i + 1]);
                        acc[2] += u32::from(src[i + 2]);
                        count += 1;
                    }
                }
            }
            if count == 0 {
                dst[o] = src[o];
                dst[o + 1] = src[o + 1];
                dst[o + 2] = src[o + 2];
            } else {
                dst[o] = (acc[0] / count) as u8;
                dst[o + 1] = (acc[1] / count) as u8;
                dst[o + 2] = (acc[2] / count) as u8;
            }
            dst[o + 3] = src[o + 3];
        }
    }
}

/// Spin radial blur: average samples along short arc toward center.
fn radial_blur_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], amount: i32) {
    let wi = w as i32;
    let hi = h as i32;
    let cx = (wi as f32) * 0.5;
    let cy = (hi as f32) * 0.5;
    let steps = amount.max(1);
    for y in 0..hi {
        for x in 0..wi {
            let mut acc = [0u32; 4];
            let mut count = 0u32;
            let dx = x as f32 - cx;
            let dy = y as f32 - cy;
            let r = (dx * dx + dy * dy).sqrt();
            let base_ang = dy.atan2(dx);
            for s in 0..steps {
                let t = (s as f32 / steps as f32) - 0.5;
                let ang = base_ang + t * 0.35; // ~20° cone
                let sx = (cx + r * ang.cos()).round() as i32;
                let sy = (cy + r * ang.sin()).round() as i32;
                if sx >= 0 && sy >= 0 && sx < wi && sy < hi {
                    let i = ((sy * wi + sx) * 4) as usize;
                    for c in 0..4 {
                        acc[c] += u32::from(src[i + c]);
                    }
                    count += 1;
                }
            }
            let o = ((y * wi + x) * 4) as usize;
            if count == 0 {
                dst[o..o + 4].copy_from_slice(&src[o..o + 4]);
            } else {
                for c in 0..4 {
                    dst[o + c] = (acc[c] / count) as u8;
                }
            }
        }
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
    fn custom_identity_kernel_preserves_rgb() {
        let w = 3u32;
        let h = 3u32;
        let mut src = vec![0u8; (w * h * 4) as usize];
        for i in 0..(w * h) as usize {
            src[i * 4] = 40;
            src[i * 4 + 1] = 80;
            src[i * 4 + 2] = 120;
            src[i * 4 + 3] = 255;
        }
        let mut dst = vec![0u8; src.len()];
        let p = serde_json::json!({
            "k0": 0, "k1": 0, "k2": 0,
            "k3": 0, "k4": 1, "k5": 0,
            "k6": 0, "k7": 0, "k8": 0,
            "scale": 1, "offset": 0
        });
        dispatch_rgba8(KernelId::Custom, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst, src);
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

    #[test]
    fn equalize_runs_without_panic() {
        let w = 4u32;
        let h = 4u32;
        let mut src = vec![0u8; 64];
        for i in 0..16 {
            let o = i * 4;
            let v = (i * 16) as u8;
            src[o] = v;
            src[o + 1] = v;
            src[o + 2] = v;
            src[o + 3] = 255;
        }
        let mut dst = vec![0u8; 64];
        dispatch_rgba8(KernelId::Equalize, &serde_json::json!({}), w, h, &src, &mut dst)
            .unwrap();
        assert_eq!(dst[3], 255);
        assert_eq!(dst.len(), src.len());
    }

    #[test]
    fn posterize_two_levels_is_binary_channels() {
        let w = 2u32;
        let h = 1u32;
        // mid gray → 0 or 255 under 2-level posterize
        let src = vec![100u8, 100, 100, 255, 200, 200, 200, 255];
        let mut dst = vec![0u8; 8];
        dispatch_rgba8(
            KernelId::Posterize,
            &serde_json::json!({"levels": 2}),
            w,
            h,
            &src,
            &mut dst,
        )
        .unwrap();
        assert!(dst[0] == 0 || dst[0] == 255);
        assert!(dst[4] == 0 || dst[4] == 255);
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn threshold_splits_luma() {
        let w = 2u32;
        let h = 1u32;
        let src = vec![10u8, 10, 10, 255, 240, 240, 240, 255];
        let mut dst = vec![0u8; 8];
        dispatch_rgba8(
            KernelId::Threshold,
            &serde_json::json!({"level": 128}),
            w,
            h,
            &src,
            &mut dst,
        )
        .unwrap();
        assert_eq!(dst[0], 0);
        assert_eq!(dst[4], 255);
    }

    #[test]
    fn invert_complements() {
        let w = 1u32;
        let h = 1u32;
        let src = vec![0u8, 128, 255, 200];
        let mut dst = vec![0u8; 4];
        dispatch_rgba8(KernelId::Invert, &serde_json::json!({}), w, h, &src, &mut dst).unwrap();
        assert_eq!(dst[0], 255);
        assert_eq!(dst[1], 127); // 255-128
        assert_eq!(dst[2], 0);
        assert_eq!(dst[3], 200);
    }

    #[test]
    fn surface_blur_preserves_hard_edge_roughly() {
        let w = 4u32;
        let h = 1u32;
        // sharp step: black | white
        let mut src = vec![0u8; 16];
        for i in 0..2 {
            let o = i * 4;
            src[o + 3] = 255;
        }
        for i in 2..4 {
            let o = i * 4;
            src[o] = 255;
            src[o + 1] = 255;
            src[o + 2] = 255;
            src[o + 3] = 255;
        }
        let mut dst = vec![0u8; 16];
        dispatch_rgba8(
            KernelId::SurfaceBlur,
            &serde_json::json!({"radius": 1, "threshold": 5}),
            w,
            h,
            &src,
            &mut dst,
        )
        .unwrap();
        // First pixel stays dark-ish; last stays bright.
        assert!(dst[0] < 64);
        assert!(dst[12] > 190);
    }
}