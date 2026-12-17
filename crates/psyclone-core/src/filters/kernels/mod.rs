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
    /// P3-19 Auto Tone: per-channel stretch to full range.
    AutoTone,
    /// P3-19 Auto Contrast: luminance stretch.
    AutoContrast,
    /// P3-19 Auto Color: gray-world white balance approx.
    AutoColor,
    /// P3-20 Smart Sharpen: unsharp with edge threshold (params: radius, amount, threshold).
    SmartSharpen,
    /// P3-19 Shadows/Highlights approx (params: shadows, highlights 0..=100).
    ShadowsHighlights,
    /// P3-19 Replace Color approx (params: targetR/G/B, repR/G/B, fuzziness).
    ReplaceColor,
    /// P3-19 Colour Lookup via built-in 3D LUT (params: lut = "identity"|"warm"|"cool"|"teal").
    ColorLookup,
    /// P3-19 Selective Color simplified (params: cyan, magenta, yellow, black −100..=100).
    SelectiveColor,
    /// P3-19 Brightness/Contrast (params: brightness −150..=150, contrast −100..=100).
    BrightnessContrast,
    /// P3-19 Levels (params: black, white, gamma in 0..1 / 0.1..10).
    Levels,
    /// P3-19 Curves master LUT (params: master array length 256, values 0..1).
    Curves,
    /// P3-19 Exposure (params: exposure, offset, gamma).
    Exposure,
    /// P6-10 HDR Toning — tone-map (display-referred) with exposure + method.
    /// params: exposure (stops), method: "reinhard" | "exposure" | "highlight".
    HdrToning,
    /// P3-19 Color Balance (params: shadows/midtones/highlights RGB arrays −100..=100).
    ColorBalance,
    /// P6-17 Blur Gallery: Field Blur (params: radius).
    FieldBlur,
    /// P6-17 Iris Blur (params: radius; centre defaults to image mid).
    IrisBlur,
    /// P6-17 Tilt-Shift (params: radius; band on mid-height).
    TiltShift,
    /// P6-17 Spin Blur (params: amount/radius).
    SpinBlur,
    /// P6-17 Path Blur stand-in → motion along +x (params: length/radius).
    PathBlur,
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
        KernelId::FieldBlur => {
            let radius = params
                .get("radius")
                .and_then(|v| v.as_f64())
                .unwrap_or(4.0)
                .max(0.0) as u32;
            let fx = params
                .get("focusX")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(width) * 0.5) as f32;
            let fy = params
                .get("focusY")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(height) * 0.5) as f32;
            crate::filters::blur_gallery::field_blur_rgba8(src, dst, width, height, fx, fy, radius);
        }
        KernelId::IrisBlur => {
            let radius = params
                .get("radius")
                .and_then(|v| v.as_f64())
                .unwrap_or(4.0)
                .max(0.0) as u32;
            let cx = params
                .get("cx")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(width) * 0.5) as f32;
            let cy = params
                .get("cy")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(height) * 0.5) as f32;
            let inner = params
                .get("innerR")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(radius.max(1))) as f32;
            let outer = params
                .get("outerR")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(radius.max(1)) * 2.0) as f32;
            crate::filters::blur_gallery::iris_blur_rgba8(
                src,
                dst,
                width,
                height,
                cx,
                cy,
                inner,
                outer,
                radius,
            );
        }
        KernelId::TiltShift => {
            let radius = params
                .get("radius")
                .and_then(|v| v.as_f64())
                .unwrap_or(4.0)
                .max(0.0) as u32;
            let band_y = params
                .get("bandY")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(height) * 0.5) as f32;
            let band_h = params
                .get("bandH")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(radius.max(1)) * 2.0) as f32;
            crate::filters::blur_gallery::tilt_shift_rgba8(
                src,
                dst,
                width,
                height,
                band_y,
                band_h,
                radius,
            );
        }
        KernelId::SpinBlur => {
            let amount = params
                .get("amount")
                .or_else(|| params.get("radius"))
                .and_then(|v| v.as_f64())
                .unwrap_or(8.0)
                .max(1.0) as f32;
            let cx = params
                .get("cx")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(width) * 0.5) as f32;
            let cy = params
                .get("cy")
                .and_then(|v| v.as_f64())
                .unwrap_or(f64::from(height) * 0.5) as f32;
            let samples = params
                .get("samples")
                .and_then(|v| v.as_u64())
                .unwrap_or(8)
                .clamp(2, 32) as u32;
            crate::filters::blur_gallery::spin_blur_rgba8(
                src,
                dst,
                width,
                height,
                cx,
                cy,
                (amount * 0.05).clamp(0.05, 1.5),
                samples,
            );
        }
        KernelId::PathBlur => {
            // Stand-in: horizontal motion blur along a synthetic path.
            let length = params
                .get("length")
                .or_else(|| params.get("radius"))
                .and_then(|v| v.as_f64())
                .unwrap_or(10.0) as i32;
            let angle = params
                .get("angle")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            motion_blur_rgba8(width, height, src, dst, length.max(1), angle);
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
            let r = params
                .get("r")
                .or_else(|| params.get("colorR"))
                .and_then(|v| v.as_f64())
                .unwrap_or(236.0)
                .clamp(0.0, 255.0) as u8;
            let g = params
                .get("g")
                .or_else(|| params.get("colorG"))
                .and_then(|v| v.as_f64())
                .unwrap_or(138.0)
                .clamp(0.0, 255.0) as u8;
            let b = params
                .get("b")
                .or_else(|| params.get("colorB"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0)
                .clamp(0.0, 255.0) as u8;
            let preserve = params
                .get("preserveLuminosity")
                .or_else(|| params.get("preserve_luminosity"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::PhotoFilter {
                    color: [r, g, b],
                    density: density.clamp(0.0, 100.0),
                    preserve_luminosity: preserve,
                },
            );
        }
        KernelId::GradientMap => {
            let parse_rgb = |prefix: &str, def: [u8; 3]| -> [u8; 3] {
                let key = |ch: &str| format!("{prefix}{ch}");
                let r = params
                    .get(key("R").as_str())
                    .or_else(|| params.get(format!("{prefix}r").as_str()))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(f64::from(def[0]))
                    .clamp(0.0, 255.0) as u8;
                let g = params
                    .get(key("G").as_str())
                    .or_else(|| params.get(format!("{prefix}g").as_str()))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(f64::from(def[1]))
                    .clamp(0.0, 255.0) as u8;
                let b = params
                    .get(key("B").as_str())
                    .or_else(|| params.get(format!("{prefix}b").as_str()))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(f64::from(def[2]))
                    .clamp(0.0, 255.0) as u8;
                [r, g, b]
            };
            let black = if let Some(arr) = params.get("black").and_then(|v| v.as_array()) {
                [
                    arr.first().and_then(|v| v.as_f64()).unwrap_or(0.0) as u8,
                    arr.get(1).and_then(|v| v.as_f64()).unwrap_or(0.0) as u8,
                    arr.get(2).and_then(|v| v.as_f64()).unwrap_or(40.0) as u8,
                ]
            } else {
                parse_rgb("black", [0, 0, 40])
            };
            let white = if let Some(arr) = params.get("white").and_then(|v| v.as_array()) {
                [
                    arr.first().and_then(|v| v.as_f64()).unwrap_or(255.0) as u8,
                    arr.get(1).and_then(|v| v.as_f64()).unwrap_or(220.0) as u8,
                    arr.get(2).and_then(|v| v.as_f64()).unwrap_or(180.0) as u8,
                ]
            } else {
                parse_rgb("white", [255, 220, 180])
            };
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::GradientMap { black, white },
            );
        }
        KernelId::BlackAndWhite => {
            // Weights as 0..1 (or percent 0..200 / 100). Defaults Rec.709.
            let parse_w = |key: &str, def: f64| -> f32 {
                let v = params.get(key).and_then(|x| x.as_f64()).unwrap_or(def);
                // Accept either 0..1 or 0..200 percent.
                if v > 1.5 {
                    (v / 100.0).clamp(0.0, 3.0) as f32
                } else {
                    v.clamp(0.0, 3.0) as f32
                }
            };
            let weights = if let Some(arr) = params.get("weights").and_then(|v| v.as_array()) {
                let mut w = [0.299f32, 0.587, 0.114, 0.0, 0.0, 0.0];
                for (i, slot) in w.iter_mut().enumerate() {
                    if let Some(v) = arr.get(i).and_then(|x| x.as_f64()) {
                        *slot = if v > 1.5 {
                            (v / 100.0).clamp(0.0, 3.0) as f32
                        } else {
                            v.clamp(0.0, 3.0) as f32
                        };
                    }
                }
                w
            } else {
                [
                    parse_w("red", 0.299),
                    parse_w("green", 0.587),
                    parse_w("blue", 0.114),
                    parse_w("cyan", 0.0),
                    parse_w("magenta", 0.0),
                    parse_w("yellow", 0.0),
                ]
            };
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::BlackAndWhite { weights },
            );
        }
        KernelId::Vibrance => {
            let vibrance = params
                .get("vibrance")
                .or_else(|| params.get("amount"))
                .and_then(|v| v.as_f64())
                .unwrap_or(30.0) as f32;
            let saturation = params
                .get("saturation")
                .and_then(|v| v.as_f64())
                .unwrap_or((vibrance as f64) * 0.5) as f32;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::Vibrance {
                    vibrance: vibrance.clamp(-100.0, 100.0),
                    saturation: saturation.clamp(-100.0, 100.0),
                },
            );
        }
        KernelId::HueSaturation => {
            let hue = params
                .get("hue")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let sat = params
                .get("saturation")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let light = params
                .get("lightness")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::HueSaturation {
                    hue: hue.clamp(-180.0, 180.0),
                    saturation: sat.clamp(-100.0, 100.0),
                    lightness: light.clamp(-100.0, 100.0),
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
            let monochrome = params
                .get("monochrome")
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let mut matrix = [
                40.0f32, 40.0, 20.0, 0.0, // R
                40.0, 40.0, 20.0, 0.0, // G
                40.0, 40.0, 20.0, 0.0, // B
            ];
            if let Some(arr) = params.get("matrix").and_then(|v| v.as_array()) {
                for (i, slot) in matrix.iter_mut().enumerate() {
                    if let Some(v) = arr.get(i).and_then(|x| x.as_f64()) {
                        *slot = v.clamp(-200.0, 200.0) as f32;
                    }
                }
            } else {
                // Flat mono keys: red/green/blue percent (copied to all output rows).
                let rr = params
                    .get("red")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(40.0) as f32;
                let rg = params
                    .get("green")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(40.0) as f32;
                let rb = params
                    .get("blue")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(20.0) as f32;
                let constant = params
                    .get("constant")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0) as f32;
                for row in 0..3 {
                    matrix[row * 4] = rr;
                    matrix[row * 4 + 1] = rg;
                    matrix[row * 4 + 2] = rb;
                    matrix[row * 4 + 3] = constant;
                }
            }
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::ChannelMixer {
                    matrix,
                    monochrome,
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
        KernelId::AutoTone => auto_tone_rgba8(width, height, src, dst),
        KernelId::AutoContrast => auto_contrast_rgba8(width, height, src, dst),
        KernelId::AutoColor => auto_color_rgba8(width, height, src, dst),
        KernelId::SmartSharpen => {
            let radius = params.get("radius").and_then(|v| v.as_f64()).unwrap_or(1.0) as i32;
            let amount = params.get("amount").and_then(|v| v.as_f64()).unwrap_or(0.8) as f32;
            let thr = params
                .get("threshold")
                .and_then(|v| v.as_f64())
                .unwrap_or(8.0) as i32;
            smart_sharpen_rgba8(width, height, src, dst, radius.max(0), amount, thr.max(0));
        }
        KernelId::ShadowsHighlights => {
            let shadows = params
                .get("shadows")
                .and_then(|v| v.as_f64())
                .unwrap_or(35.0) as f32;
            let highlights = params
                .get("highlights")
                .and_then(|v| v.as_f64())
                .unwrap_or(25.0) as f32;
            shadows_highlights_rgba8(width, height, src, dst, shadows, highlights);
        }
        KernelId::ReplaceColor => {
            let tr = params.get("targetR").and_then(|v| v.as_f64()).unwrap_or(255.0) as u8;
            let tg = params.get("targetG").and_then(|v| v.as_f64()).unwrap_or(0.0) as u8;
            let tb = params.get("targetB").and_then(|v| v.as_f64()).unwrap_or(0.0) as u8;
            let rr = params.get("repR").and_then(|v| v.as_f64()).unwrap_or(0.0) as u8;
            let rg = params.get("repG").and_then(|v| v.as_f64()).unwrap_or(255.0) as u8;
            let rb = params.get("repB").and_then(|v| v.as_f64()).unwrap_or(0.0) as u8;
            let fuzz = params
                .get("fuzziness")
                .and_then(|v| v.as_f64())
                .unwrap_or(40.0) as i32;
            replace_color_rgba8(width, height, src, dst, [tr, tg, tb], [rr, rg, rb], fuzz.max(1));
        }
        KernelId::ColorLookup => {
            // Prefer full .cube text when provided (**P3-19**).
            if let Some(cube_text) = params.get("cubeText").and_then(|v| v.as_str()) {
                match crate::filters::cube::parse_cube(cube_text) {
                    Ok(lut) => {
                        crate::filters::cube::apply_cube_rgba8(&lut, width, height, src, dst);
                    }
                    Err(e) => return Err(format!("cube LUT: {e}")),
                }
            } else {
                let lut = params
                    .get("lut")
                    .and_then(|v| v.as_str())
                    .unwrap_or("warm");
                color_lookup_rgba8(width, height, src, dst, lut);
            }
        }
        KernelId::SelectiveColor => {
            let c = params.get("cyan").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let m = params.get("magenta").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let y = params.get("yellow").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            let k = params.get("black").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
            selective_color_rgba8(width, height, src, dst, c, m, y, k);
        }
        KernelId::BrightnessContrast => {
            let brightness = params
                .get("brightness")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let contrast = params
                .get("contrast")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            apply_adjustment_lut_rgba8(
                src,
                dst,
                &crate::document::AdjustmentParams::BrightnessContrast {
                    brightness,
                    contrast,
                },
            );
        }
        KernelId::Levels => {
            let black = params
                .get("black")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let white = params
                .get("white")
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0) as f32;
            let gamma = params
                .get("gamma")
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0) as f32;
            apply_adjustment_lut_rgba8(
                src,
                dst,
                &crate::document::AdjustmentParams::Levels {
                    black: black.clamp(0.0, 1.0),
                    white: white.clamp(0.0, 1.0).max(black + 1e-3),
                    gamma: gamma.clamp(0.1, 10.0),
                },
            );
        }
        KernelId::Curves => {
            let master = parse_master_curve(params);
            apply_adjustment_lut_rgba8(
                src,
                dst,
                &crate::document::AdjustmentParams::Curves { master },
            );
        }
        KernelId::Exposure => {
            let exposure = params
                .get("exposure")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let offset = params
                .get("offset")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let gamma = params
                .get("gamma")
                .and_then(|v| v.as_f64())
                .unwrap_or(1.0) as f32;
            apply_adjustment_lut_rgba8(
                src,
                dst,
                &crate::document::AdjustmentParams::Exposure {
                    exposure,
                    offset,
                    gamma: gamma.clamp(0.1, 10.0),
                },
            );
        }
        KernelId::HdrToning => {
            let exposure = params
                .get("exposure")
                .or_else(|| params.get("amount"))
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0) as f32;
            let method = params
                .get("method")
                .and_then(|v| v.as_str())
                .unwrap_or("reinhard");
            hdr_toning_rgba8(src, dst, n, exposure, method);
        }
        KernelId::ColorBalance => {
            let parse3 = |key: &str| -> [f32; 3] {
                if let Some(arr) = params.get(key).and_then(|v| v.as_array()) {
                    let mut out = [0.0f32; 3];
                    for (i, slot) in out.iter_mut().enumerate() {
                        *slot = arr
                            .get(i)
                            .and_then(|v| v.as_f64())
                            .unwrap_or(0.0)
                            .clamp(-100.0, 100.0) as f32;
                    }
                    return out;
                }
                // Flat keys: midR/midG/midB etc.
                let (a, b, c) = match key {
                    "shadows" => ("shadowR", "shadowG", "shadowB"),
                    "highlights" => ("highR", "highG", "highB"),
                    _ => ("midR", "midG", "midB"),
                };
                [
                    params.get(a).and_then(|v| v.as_f64()).unwrap_or(0.0) as f32,
                    params.get(b).and_then(|v| v.as_f64()).unwrap_or(0.0) as f32,
                    params.get(c).and_then(|v| v.as_f64()).unwrap_or(0.0) as f32,
                ]
            };
            apply_params_rgba8(
                width,
                height,
                src,
                dst,
                &crate::document::AdjustmentParams::ColorBalance {
                    shadows: parse3("shadows"),
                    midtones: parse3("midtones"),
                    highlights: parse3("highlights"),
                },
            );
        }
    }
    Ok(())
}

/// HDR Toning (**P6-10**): tone-map display-referred RGBA8 via linear decode →
/// exposure → method → encode. Not a full PS HDR Toning suite; honest methods:
/// - `reinhard`: x/(1+x) after exposure
/// - `exposure`: exposure+offset only (alias of simple Exposure)
/// - `highlight`: soft-compress highlights above 0.7 linear
fn hdr_toning_rgba8(src: &[u8], dst: &mut [u8], n_bytes: usize, exposure: f32, method: &str) {
    use crate::tiles::{linear_to_srgb, srgb_to_linear};
    let mul = 2f32.powf(exposure.clamp(-5.0, 5.0));
    let method = method.to_ascii_lowercase();
    let pixels = n_bytes / 4;
    for i in 0..pixels {
        let o = i * 4;
        if o + 3 >= src.len() || o + 3 >= dst.len() {
            break;
        }
        let a = src[o + 3];
        if a == 0 {
            dst[o] = 0;
            dst[o + 1] = 0;
            dst[o + 2] = 0;
            dst[o + 3] = 0;
            continue;
        }
        let mut rgb = [0f32; 3];
        for c in 0..3 {
            let u = f32::from(src[o + c]) / 255.0;
            rgb[c] = srgb_to_linear(u) * mul;
        }
        match method.as_str() {
            "exposure" => {
                // leave rgb as exposure-scaled linear
            }
            "highlight" => {
                for c in 0..3 {
                    let x = rgb[c];
                    // Compress highlights: above 0.7, soft asymptote
                    rgb[c] = if x <= 0.7 {
                        x
                    } else {
                        0.7 + (x - 0.7) / (1.0 + (x - 0.7) * 2.0)
                    };
                }
            }
            _ => {
                // reinhard
                for c in 0..3 {
                    let x = rgb[c].max(0.0);
                    rgb[c] = x / (1.0 + x);
                }
            }
        }
        for c in 0..3 {
            let u = linear_to_srgb(rgb[c].clamp(0.0, 1.0));
            dst[o + c] = (u * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = a;
    }
}

fn parse_master_curve(params: &serde_json::Value) -> Vec<f32> {
    if let Some(arr) = params.get("master").and_then(|v| v.as_array()) {
        if arr.len() == 256 {
            return arr
                .iter()
                .map(|v| v.as_f64().unwrap_or(0.0) as f32)
                .collect();
        }
    }
    // Identity
    (0..256).map(|i| i as f32 / 255.0).collect()
}

fn apply_adjustment_lut_rgba8(
    src: &[u8],
    dst: &mut [u8],
    params: &crate::document::AdjustmentParams,
) {
    let lut = crate::filters::adjust::build_lut(params);
    let n = src.len() / 4;
    for i in 0..n {
        let o = i * 4;
        dst[o] = lut.r[src[o] as usize];
        dst[o + 1] = lut.g[src[o + 1] as usize];
        dst[o + 2] = lut.b[src[o + 2] as usize];
        dst[o + 3] = src[o + 3];
    }
}

fn channel_min_max(src: &[u8], n: usize, ch: usize) -> (u8, u8) {
    let mut lo = 255u8;
    let mut hi = 0u8;
    for i in 0..n {
        let v = src[i * 4 + ch];
        if v < lo {
            lo = v;
        }
        if v > hi {
            hi = v;
        }
    }
    (lo, hi)
}

fn stretch_channel(v: u8, lo: u8, hi: u8) -> u8 {
    if hi <= lo {
        return v;
    }
    let t = (u32::from(v.saturating_sub(lo)) * 255) / u32::from(hi - lo);
    t.min(255) as u8
}

/// Per-channel min/max stretch (Auto Tone approx).
fn auto_tone_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let n = (w as usize) * (h as usize);
    let (rlo, rhi) = channel_min_max(src, n, 0);
    let (glo, ghi) = channel_min_max(src, n, 1);
    let (blo, bhi) = channel_min_max(src, n, 2);
    for i in 0..n {
        let o = i * 4;
        dst[o] = stretch_channel(src[o], rlo, rhi);
        dst[o + 1] = stretch_channel(src[o + 1], glo, ghi);
        dst[o + 2] = stretch_channel(src[o + 2], blo, bhi);
        dst[o + 3] = src[o + 3];
    }
}

/// Luminance stretch (Auto Contrast approx).
fn auto_contrast_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let n = (w as usize) * (h as usize);
    let mut lo = 255u8;
    let mut hi = 0u8;
    for i in 0..n {
        let o = i * 4;
        let y = ((u16::from(src[o]) * 30 + u16::from(src[o + 1]) * 59 + u16::from(src[o + 2]) * 11)
            / 100) as u8;
        if y < lo {
            lo = y;
        }
        if y > hi {
            hi = y;
        }
    }
    for i in 0..n {
        let o = i * 4;
        dst[o] = stretch_channel(src[o], lo, hi);
        dst[o + 1] = stretch_channel(src[o + 1], lo, hi);
        dst[o + 2] = stretch_channel(src[o + 2], lo, hi);
        dst[o + 3] = src[o + 3];
    }
}

/// Gray-world white balance (Auto Color approx).
fn auto_color_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8]) {
    let n = (w as usize) * (h as usize);
    let mut sr = 0u64;
    let mut sg = 0u64;
    let mut sb = 0u64;
    let mut c = 0u64;
    for i in 0..n {
        let o = i * 4;
        if src[o + 3] < 8 {
            continue;
        }
        sr += u64::from(src[o]);
        sg += u64::from(src[o + 1]);
        sb += u64::from(src[o + 2]);
        c += 1;
    }
    if c == 0 {
        dst[..n * 4].copy_from_slice(&src[..n * 4]);
        return;
    }
    let ar = (sr / c) as f32;
    let ag = (sg / c) as f32;
    let ab = (sb / c) as f32;
    let gray = (ar + ag + ab) / 3.0;
    let gr = if ar > 1.0 { gray / ar } else { 1.0 };
    let gg = if ag > 1.0 { gray / ag } else { 1.0 };
    let gb = if ab > 1.0 { gray / ab } else { 1.0 };
    for i in 0..n {
        let o = i * 4;
        dst[o] = (f32::from(src[o]) * gr).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (f32::from(src[o + 1]) * gg).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (f32::from(src[o + 2]) * gb).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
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

/// Smart Sharpen: unsharp only where |src−blur| exceeds threshold (edge-ish).
fn smart_sharpen_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    radius: i32,
    amount: f32,
    threshold: i32,
) {
    let mut blur = vec![0u8; src.len()];
    box_blur_rgba8(w, h, src, &mut blur, radius);
    let n = (w as usize) * (h as usize);
    let thr = threshold.max(0) as f32;
    for i in 0..n {
        let o = i * 4;
        // Luma delta as edge strength proxy.
        let sy = 0.299 * f32::from(src[o])
            + 0.587 * f32::from(src[o + 1])
            + 0.114 * f32::from(src[o + 2]);
        let by = 0.299 * f32::from(blur[o])
            + 0.587 * f32::from(blur[o + 1])
            + 0.114 * f32::from(blur[o + 2]);
        let edge = (sy - by).abs();
        if edge < thr {
            dst[o..o + 4].copy_from_slice(&src[o..o + 4]);
            continue;
        }
        // Soft ramp above threshold.
        let t = ((edge - thr) / (thr + 16.0)).clamp(0.0, 1.0);
        let am = amount * t;
        for c in 0..3 {
            let s = f32::from(src[o + c]);
            let b = f32::from(blur[o + c]);
            let v = s + (s - b) * am;
            dst[o + c] = v.clamp(0.0, 255.0) as u8;
        }
        dst[o + 3] = src[o + 3];
    }
}

/// Lift shadows / pull highlights by luminance curve (Photoshop-ish stand-in).
fn shadows_highlights_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    shadows: f32,
    highlights: f32,
) {
    let n = (w as usize) * (h as usize);
    let sh = (shadows / 100.0).clamp(0.0, 1.0);
    let hi = (highlights / 100.0).clamp(0.0, 1.0);
    for i in 0..n {
        let o = i * 4;
        let r = f32::from(src[o]);
        let g = f32::from(src[o + 1]);
        let b = f32::from(src[o + 2]);
        let y = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0;
        // Shadow weight: high in darks; highlight weight: high in brights.
        let w_sh = (1.0 - y).powf(1.6) * sh;
        let w_hi = y.powf(1.6) * hi;
        // Lift shadows toward mid; compress highlights toward mid.
        let delta = w_sh * 0.45 * 255.0 - w_hi * 0.35 * 255.0;
        dst[o] = (r + delta).clamp(0.0, 255.0) as u8;
        dst[o + 1] = (g + delta).clamp(0.0, 255.0) as u8;
        dst[o + 2] = (b + delta).clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
}

/// Soft-replace colors within fuzziness of target (RGB euclidean).
fn replace_color_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    target: [u8; 3],
    replacement: [u8; 3],
    fuzziness: i32,
) {
    let n = (w as usize) * (h as usize);
    let fuzz = fuzziness.max(1) as f32;
    let tr = f32::from(target[0]);
    let tg = f32::from(target[1]);
    let tb = f32::from(target[2]);
    let rr = f32::from(replacement[0]);
    let rg = f32::from(replacement[1]);
    let rb = f32::from(replacement[2]);
    for i in 0..n {
        let o = i * 4;
        let r = f32::from(src[o]);
        let g = f32::from(src[o + 1]);
        let b = f32::from(src[o + 2]);
        let d = ((r - tr).powi(2) + (g - tg).powi(2) + (b - tb).powi(2)).sqrt();
        if d >= fuzz {
            dst[o..o + 4].copy_from_slice(&src[o..o + 4]);
            continue;
        }
        let t = 1.0 - (d / fuzz);
        dst[o] = (r + (rr - r) * t).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (g + (rg - g) * t).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (b + (rb - b) * t).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
}

/// Apply a built-in 3×3×3 lattice LUT (trilinear) — Colour Lookup stand-in without .cube files.
fn color_lookup_rgba8(w: u32, h: u32, src: &[u8], dst: &mut [u8], lut_name: &str) {
    // 2³ corners of unit cube mapped through a style transform, then trilinear.
    // Lattice size N=2 is coarse but deterministic and fast; upgrade path is N=17 .cube.
    let map = |r: f32, g: f32, b: f32| -> [f32; 3] {
        match lut_name {
            "identity" => [r, g, b],
            "cool" => [
                (r * 0.92).clamp(0.0, 1.0),
                (g * 0.98 + 0.02).clamp(0.0, 1.0),
                (b * 1.08).min(1.0),
            ],
            "teal" => {
                // Shadows toward teal, highs toward orange-ish.
                let y = 0.299 * r + 0.587 * g + 0.114 * b;
                let t = (1.0 - y).clamp(0.0, 1.0);
                [
                    (r * (1.0 - 0.15 * t) + 0.05 * y).clamp(0.0, 1.0),
                    (g * (1.0 + 0.05 * t)).clamp(0.0, 1.0),
                    (b * (1.0 + 0.12 * t) - 0.04 * y).clamp(0.0, 1.0),
                ]
            }
            // "warm" default
            _ => [
                (r * 1.08).min(1.0),
                (g * 0.98 + 0.02).clamp(0.0, 1.0),
                (b * 0.90).clamp(0.0, 1.0),
            ],
        }
    };
    let n = (w as usize) * (h as usize);
    for i in 0..n {
        let o = i * 4;
        let r = f32::from(src[o]) / 255.0;
        let g = f32::from(src[o + 1]) / 255.0;
        let b = f32::from(src[o + 2]) / 255.0;
        // Sample 2³ lattice via continuous map (equivalent to analytic LUT).
        let out = map(r, g, b);
        dst[o] = (out[0] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (out[1] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (out[2] * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = src[o + 3];
    }
}

/// Selective Color relative mode on neutrals + primaries (simplified CMYK shift).
fn selective_color_rgba8(
    w: u32,
    h: u32,
    src: &[u8],
    dst: &mut [u8],
    cyan: f32,
    magenta: f32,
    yellow: f32,
    black: f32,
) {
    let n = (w as usize) * (h as usize);
    // Percent → fraction; Photoshop uses −100..=100.
    let dc = (cyan / 100.0).clamp(-1.0, 1.0);
    let dm = (magenta / 100.0).clamp(-1.0, 1.0);
    let dy = (yellow / 100.0).clamp(-1.0, 1.0);
    let dk = (black / 100.0).clamp(-1.0, 1.0);
    for i in 0..n {
        let o = i * 4;
        let r = f32::from(src[o]) / 255.0;
        let g = f32::from(src[o + 1]) / 255.0;
        let b = f32::from(src[o + 2]) / 255.0;
        // RGB → approximate CMY
        let c = 1.0 - r;
        let m = 1.0 - g;
        let y = 1.0 - b;
        // Relative: amount * remaining (1 − component).
        let c2 = (c + dc * (1.0 - c)).clamp(0.0, 1.0);
        let m2 = (m + dm * (1.0 - m)).clamp(0.0, 1.0);
        let y2 = (y + dy * (1.0 - y)).clamp(0.0, 1.0);
        // Black pull darkens all channels.
        let k_mul = (1.0 - dk * 0.5).clamp(0.0, 1.0);
        let r2 = ((1.0 - c2) * k_mul).clamp(0.0, 1.0);
        let g2 = ((1.0 - m2) * k_mul).clamp(0.0, 1.0);
        let b2 = ((1.0 - y2) * k_mul).clamp(0.0, 1.0);
        dst[o] = (r2 * 255.0).round() as u8;
        dst[o + 1] = (g2 * 255.0).round() as u8;
        dst[o + 2] = (b2 * 255.0).round() as u8;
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
    fn auto_tone_stretches_flat_mid_gray_range() {
        let w = 4u32;
        let h = 4u32;
        let mut src = vec![0u8; (w * h * 4) as usize];
        for i in 0..(w * h) as usize {
            // compressed range 64..192
            let v = if i % 2 == 0 { 64 } else { 192 };
            src[i * 4] = v;
            src[i * 4 + 1] = v;
            src[i * 4 + 2] = v;
            src[i * 4 + 3] = 255;
        }
        let mut dst = vec![0u8; src.len()];
        dispatch_rgba8(KernelId::AutoTone, &serde_json::json!({}), w, h, &src, &mut dst)
            .unwrap();
        // After stretch, extremes should approach 0 and 255
        let mut lo = 255u8;
        let mut hi = 0u8;
        for i in 0..(w * h) as usize {
            lo = lo.min(dst[i * 4]);
            hi = hi.max(dst[i * 4]);
        }
        assert!(lo <= 5, "lo={lo}");
        assert!(hi >= 250, "hi={hi}");
    }

    #[test]
    fn auto_contrast_stretches_luminance_range() {
        let w = 4u32;
        let h = 4u32;
        let mut src = vec![0u8; (w * h * 4) as usize];
        for i in 0..(w * h) as usize {
            let v = if i % 2 == 0 { 80 } else { 160 };
            src[i * 4] = v;
            src[i * 4 + 1] = v;
            src[i * 4 + 2] = v;
            src[i * 4 + 3] = 255;
        }
        let mut dst = vec![0u8; src.len()];
        dispatch_rgba8(
            KernelId::AutoContrast,
            &serde_json::json!({}),
            w,
            h,
            &src,
            &mut dst,
        )
        .unwrap();
        let mut lo = 255u8;
        let mut hi = 0u8;
        for i in 0..(w * h) as usize {
            lo = lo.min(dst[i * 4]);
            hi = hi.max(dst[i * 4]);
        }
        assert!(lo <= 5, "lo={lo}");
        assert!(hi >= 250, "hi={hi}");
    }

    #[test]
    fn auto_color_neutralizes_red_cast() {
        let w = 2u32;
        let h = 2u32;
        // Uniform warm cast: R high, G/B low → gray-world pulls toward neutral.
        let mut src = vec![0u8; (w * h * 4) as usize];
        for i in 0..(w * h) as usize {
            src[i * 4] = 200;
            src[i * 4 + 1] = 100;
            src[i * 4 + 2] = 100;
            src[i * 4 + 3] = 255;
        }
        let mut dst = vec![0u8; src.len()];
        dispatch_rgba8(KernelId::AutoColor, &serde_json::json!({}), w, h, &src, &mut dst)
            .unwrap();
        // After WB, R should drop relative to G/B (not identical under integer math).
        assert!(dst[0] < 200, "r should decrease from cast");
        assert!(dst[1] > 100, "g should increase");
        // Alpha preserved.
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn smart_sharpen_leaves_flat_field_unchanged() {
        let w = 4u32;
        let h = 4u32;
        let src = vec![128u8; (w * h * 4) as usize];
        let mut dst = vec![0u8; src.len()];
        // threshold high enough that zero edge never fires
        let p = serde_json::json!({ "radius": 1, "amount": 2.0, "threshold": 20 });
        dispatch_rgba8(KernelId::SmartSharpen, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst, src);
    }

    #[test]
    fn brightness_contrast_raises_mid_gray() {
        let w = 1u32;
        let h = 1u32;
        let src = [100u8, 100, 100, 255];
        let mut dst = [0u8; 4];
        let p = serde_json::json!({ "brightness": 40.0, "contrast": 0.0 });
        dispatch_rgba8(KernelId::BrightnessContrast, &p, w, h, &src, &mut dst).unwrap();
        assert!(dst[0] > 100, "brightness should lift mid gray");
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn levels_black_point_crushes_low() {
        let w = 1u32;
        let h = 1u32;
        let src = [20u8, 20, 20, 255];
        let mut dst = [0u8; 4];
        // black=0.2 maps 20/255≈0.078 → 0
        let p = serde_json::json!({ "black": 0.2, "white": 1.0, "gamma": 1.0 });
        dispatch_rgba8(KernelId::Levels, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst[0], 0);
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn curves_identity_preserves() {
        let w = 2u32;
        let h = 1u32;
        let src = [40u8, 80, 120, 255, 200, 150, 100, 255];
        let mut dst = [0u8; 8];
        let master: Vec<f64> = (0..256).map(|i| i as f64 / 255.0).collect();
        let p = serde_json::json!({ "master": master });
        dispatch_rgba8(KernelId::Curves, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(&dst[..], &src[..]);
    }

    #[test]
    fn hue_sat_zero_is_identity() {
        let w = 1u32;
        let h = 1u32;
        let src = [200u8, 40, 40, 255];
        let mut dst = [0u8; 4];
        let p = serde_json::json!({ "hue": 0.0, "saturation": 0.0, "lightness": 0.0 });
        dispatch_rgba8(KernelId::HueSaturation, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst, src);
    }

    #[test]
    fn color_balance_mid_red_lifts() {
        let w = 1u32;
        let h = 1u32;
        let src = [128u8, 128, 128, 255];
        let mut dst = [0u8; 4];
        let p = serde_json::json!({
            "midtones": [50.0, 0.0, 0.0],
            "shadows": [0.0, 0.0, 0.0],
            "highlights": [0.0, 0.0, 0.0]
        });
        dispatch_rgba8(KernelId::ColorBalance, &p, w, h, &src, &mut dst).unwrap();
        assert!(dst[0] > 128, "red should lift");
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn black_and_white_percent_weights() {
        let w = 1u32;
        let h = 1u32;
        let src = [255u8, 0, 0, 255];
        let mut dst = [0u8; 4];
        // Pure red source, red weight 100% → gray 255.
        let p = serde_json::json!({ "red": 100.0, "green": 0.0, "blue": 0.0 });
        dispatch_rgba8(KernelId::BlackAndWhite, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst[0], dst[1]);
        assert_eq!(dst[1], dst[2]);
        assert!(dst[0] > 200, "red-only BW should be bright, got {}", dst[0]);
    }

    #[test]
    fn channel_mixer_mono_zero_is_black() {
        let w = 1u32;
        let h = 1u32;
        let src = [200u8, 100, 50, 255];
        let mut dst = [0u8; 4];
        let p = serde_json::json!({
            "red": 0.0, "green": 0.0, "blue": 0.0,
            "constant": 0.0, "monochrome": true
        });
        dispatch_rgba8(KernelId::ChannelMixer, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst[0], 0);
        assert_eq!(dst[1], 0);
        assert_eq!(dst[2], 0);
    }

    #[test]
    fn shadows_highlights_lifts_dark_pixels() {
        let w = 2u32;
        let h = 1u32;
        let src = vec![20u8, 20, 20, 255, 240, 240, 240, 255];
        let mut dst = vec![0u8; 8];
        let p = serde_json::json!({ "shadows": 80.0, "highlights": 80.0 });
        dispatch_rgba8(KernelId::ShadowsHighlights, &p, w, h, &src, &mut dst).unwrap();
        assert!(dst[0] > src[0], "shadows should lift");
        assert!(dst[4] < src[4], "highlights should pull down");
    }

    #[test]
    fn replace_color_swaps_exact_match() {
        let w = 2u32;
        let h = 1u32;
        // pixel0 pure red → green; pixel1 blue stays
        let src = vec![255u8, 0, 0, 255, 0, 0, 255, 255];
        let mut dst = vec![0u8; 8];
        let p = serde_json::json!({
            "targetR": 255, "targetG": 0, "targetB": 0,
            "repR": 0, "repG": 255, "repB": 0,
            "fuzziness": 10
        });
        dispatch_rgba8(KernelId::ReplaceColor, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst[0], 0);
        assert_eq!(dst[1], 255);
        assert_eq!(dst[2], 0);
        assert_eq!(&dst[4..8], &src[4..8]);
    }

    #[test]
    fn color_lookup_identity_preserves() {
        let w = 2u32;
        let h = 2u32;
        let mut src = vec![0u8; (w * h * 4) as usize];
        for i in 0..(w * h) as usize {
            src[i * 4] = 40;
            src[i * 4 + 1] = 80;
            src[i * 4 + 2] = 120;
            src[i * 4 + 3] = 255;
        }
        let mut dst = vec![0u8; src.len()];
        let p = serde_json::json!({ "lut": "identity" });
        dispatch_rgba8(KernelId::ColorLookup, &p, w, h, &src, &mut dst).unwrap();
        assert_eq!(dst, src);
    }

    #[test]
    fn color_lookup_cube_text_identity_preserves() {
        let w = 1u32;
        let h = 1u32;
        let src = vec![64u8, 96, 160, 255];
        let mut dst = vec![0u8; 4];
        let p = serde_json::json!({
            "cubeText": crate::filters::cube::identity_cube_2_text()
        });
        dispatch_rgba8(KernelId::ColorLookup, &p, w, h, &src, &mut dst).unwrap();
        assert!((dst[0] as i32 - 64).abs() <= 1);
        assert!((dst[1] as i32 - 96).abs() <= 1);
        assert!((dst[2] as i32 - 160).abs() <= 1);
        assert_eq!(dst[3], 255);
    }

    #[test]
    fn color_lookup_warm_boosts_red() {
        let w = 1u32;
        let h = 1u32;
        let src = vec![100u8, 100, 100, 255];
        let mut dst = vec![0u8; 4];
        let p = serde_json::json!({ "lut": "warm" });
        dispatch_rgba8(KernelId::ColorLookup, &p, w, h, &src, &mut dst).unwrap();
        assert!(dst[0] > src[0], "warm should lift red");
        assert!(dst[2] <= src[2], "warm should not lift blue");
    }

    #[test]
    fn selective_color_cyan_pull_reduces_red() {
        let w = 1u32;
        let h = 1u32;
        let src = vec![200u8, 100, 100, 255];
        let mut dst = vec![0u8; 4];
        // More cyan → less red
        let p = serde_json::json!({ "cyan": 50.0, "magenta": 0.0, "yellow": 0.0, "black": 0.0 });
        dispatch_rgba8(KernelId::SelectiveColor, &p, w, h, &src, &mut dst).unwrap();
        assert!(dst[0] < src[0], "cyan+ should reduce red");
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
    fn hdr_toning_reinhard_compresses_highlights() {
        let w = 1u32;
        let h = 1u32;
        // Near-white after exposure should compress under Reinhard.
        let src = vec![250u8, 250, 250, 255];
        let mut dst = vec![0u8; 4];
        dispatch_rgba8(
            KernelId::HdrToning,
            &serde_json::json!({ "exposure": 1.0, "method": "reinhard" }),
            w,
            h,
            &src,
            &mut dst,
        )
        .unwrap();
        assert_eq!(dst[3], 255);
        // Bright pixel remains bright after tonemap.
        assert!(dst[0] > 100);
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