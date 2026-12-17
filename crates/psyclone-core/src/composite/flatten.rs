//! Flatten layer stack to a flat RGBA8 buffer — CPU present path.
//!
//! Spine **A2**: 8/16-bit blend in gamma-encoded space; 32-bit (F32) blend in
//! linear light (`tiles/f32.rs` sRGB encode/decode). Present is always RGBA8.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use psyclone_protocol::DocRect;

use crate::composite::cpu::{Rgb, blend_rgb};
use crate::document::BlendMode;
use crate::paint::flatten_store_roi;
use crate::tiles::{TileStore, linear_to_srgb, srgb_to_linear};

/// One source layer for CPU flatten.
pub struct FlattenLayer<'a> {
    pub store: &'a mut TileStore,
    pub opacity: u8,
    pub blend: BlendMode,
    pub visible: bool,
}

/// Composite `layers` (bottom-first) over transparent into ROI RGBA8.
pub fn flatten_layers_rgba8(
    layers: &mut [FlattenLayer<'_>],
    roi: DocRect,
) -> Result<Vec<u8>, String> {
    if roi.width <= 0 || roi.height <= 0 {
        return Ok(Vec::new());
    }
    let n = (roi.width as usize) * (roi.height as usize) * 4;
    let mut dst = vec![0u8; n];
    for layer in layers.iter_mut() {
        if !layer.visible {
            continue;
        }
        let src = flatten_store_roi(layer.store, roi).map_err(|e| e.to_string())?;
        if src.len() < n {
            continue;
        }
        composite_layer_over(&src, &mut dst, layer.opacity, layer.blend, false);
    }
    Ok(dst)
}

/// Composite one straight RGBA8 layer over `dst` (same length) with opacity + blend.
/// Gamma-encoded (8/16-bit documents — Spine A2 / C8).
pub fn composite_layer_over_rgba8(src: &[u8], dst: &mut [u8], opacity: u8, mode: BlendMode) {
    composite_layer_over(src, dst, opacity, mode, false);
}

/// Composite with optional **linear-light** blend (**P6-10** / Spine A2 for F32).
///
/// When `linear` is true, RGB channels are decoded sRGB→linear before blend and
/// re-encoded linear→sRGB after (alpha stays linear 0..=1). Present buffer is
/// still RGBA8 display-referred.
pub fn composite_layer_over_rgba8_ex(
    src: &[u8],
    dst: &mut [u8],
    opacity: u8,
    mode: BlendMode,
    linear: bool,
) {
    composite_layer_over(src, dst, opacity, mode, linear);
}

fn composite_layer_over(src: &[u8], dst: &mut [u8], opacity: u8, mode: BlendMode, linear: bool) {
    let pixels = src.len() / 4;
    let op = f32::from(opacity) / 255.0;
    for i in 0..pixels {
        let o = i * 4;
        let sa = (f32::from(src[o + 3]) / 255.0) * op;
        if sa <= 0.0 {
            continue;
        }
        let da = f32::from(dst[o + 3]) / 255.0;
        let cs = decode_rgb(src[o], src[o + 1], src[o + 2], linear);
        let cb = if da > 0.0 {
            decode_rgb(dst[o], dst[o + 1], dst[o + 2], linear)
        } else {
            Rgb::new(0.0, 0.0, 0.0)
        };
        let br = blend_rgb(mode, cb, cs);
        let out_a = sa + da * (1.0 - sa);
        if out_a <= 0.0 {
            continue;
        }
        let cr = (br.r * sa + cb.r * da * (1.0 - sa)) / out_a;
        let cg = (br.g * sa + cb.g * da * (1.0 - sa)) / out_a;
        let cb_out = (br.b * sa + cb.b * da * (1.0 - sa)) / out_a;
        let (r8, g8, b8) = encode_rgb(cr, cg, cb_out, linear);
        dst[o] = r8;
        dst[o + 1] = g8;
        dst[o + 2] = b8;
        dst[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

#[inline]
fn decode_rgb(r: u8, g: u8, b: u8, linear: bool) -> Rgb {
    let rf = f32::from(r) / 255.0;
    let gf = f32::from(g) / 255.0;
    let bf = f32::from(b) / 255.0;
    if linear {
        Rgb::new(srgb_to_linear(rf), srgb_to_linear(gf), srgb_to_linear(bf))
    } else {
        Rgb::new(rf, gf, bf)
    }
}

#[inline]
fn encode_rgb(r: f32, g: f32, b: f32, linear: bool) -> (u8, u8, u8) {
    let (rf, gf, bf) = if linear {
        (
            linear_to_srgb(r.clamp(0.0, 1.0)),
            linear_to_srgb(g.clamp(0.0, 1.0)),
            linear_to_srgb(b.clamp(0.0, 1.0)),
        )
    } else {
        (r.clamp(0.0, 1.0), g.clamp(0.0, 1.0), b.clamp(0.0, 1.0))
    };
    (
        (rf * 255.0).round().clamp(0.0, 255.0) as u8,
        (gf * 255.0).round().clamp(0.0, 255.0) as u8,
        (bf * 255.0).round().clamp(0.0, 255.0) as u8,
    )
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::paint::tip::BrushTip;
    use crate::paint::{PaintColor, stamp_dab};
    use crate::tiles::{BitDepth, TileStore, TileStoreId, TileStoreSpec};

    #[test]
    fn flatten_shows_paint() {
        let mut store = TileStore::new(
            TileStoreId(1),
            TileStoreSpec {
                tile_size: 64,
                depth: BitDepth::U8,
                channel_count: 4,
                default_pixel: Default::default(),
            },
        )
        .unwrap();
        stamp_dab(
            &mut store,
            10.0,
            10.0,
            BrushTip {
                diameter_px: 8.0,
                hardness: 1.0,
            },
            PaintColor {
                r: 0,
                g: 255,
                b: 0,
                a: 255,
            },
            1.0,
            false,
        )
        .unwrap();
        let mut layers = [FlattenLayer {
            store: &mut store,
            opacity: 255,
            blend: BlendMode::NORMAL,
            visible: true,
        }];
        let out = flatten_layers_rgba8(
            &mut layers,
            DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            },
        )
        .unwrap();
        let i = ((10 * 64 + 10) * 4) as usize;
        assert_eq!(out[i + 1], 255);
    }

    /// Spine A2: mid-grey multiply in linear is darker than gamma-space multiply.
    #[test]
    fn linear_multiply_darker_than_gamma() {
        // 128/255 ≈ 0.5 display grey over same grey with MULTIPLY.
        let mut gamma_dst = [128u8, 128, 128, 255];
        let src = [128u8, 128, 128, 255];
        composite_layer_over_rgba8_ex(&src, &mut gamma_dst, 255, BlendMode::MULTIPLY, false);
        let mut lin_dst = [128u8, 128, 128, 255];
        composite_layer_over_rgba8_ex(&src, &mut lin_dst, 255, BlendMode::MULTIPLY, true);
        // Linear path result should be strictly darker (smaller RGB) than gamma path.
        assert!(
            lin_dst[0] < gamma_dst[0],
            "linear {lin_dst:?} should be darker than gamma {gamma_dst:?}"
        );
    }
}
