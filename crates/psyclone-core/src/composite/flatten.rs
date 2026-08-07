//! Flatten layer stack to a flat RGBA8 buffer — CPU present path.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use psyclone_protocol::DocRect;

use crate::composite::cpu::{blend_rgb, Rgb};
use crate::document::BlendMode;
use crate::paint::flatten_store_roi;
use crate::tiles::TileStore;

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
        composite_layer_over(&src, &mut dst, layer.opacity, layer.blend);
    }
    Ok(dst)
}

/// Composite one straight RGBA8 layer over `dst` (same length) with opacity + blend.
pub fn composite_layer_over_rgba8(src: &[u8], dst: &mut [u8], opacity: u8, mode: BlendMode) {
    composite_layer_over(src, dst, opacity, mode);
}

fn composite_layer_over(src: &[u8], dst: &mut [u8], opacity: u8, mode: BlendMode) {
    let pixels = src.len() / 4;
    let op = f32::from(opacity) / 255.0;
    for i in 0..pixels {
        let o = i * 4;
        let sa = (f32::from(src[o + 3]) / 255.0) * op;
        if sa <= 0.0 {
            continue;
        }
        let da = f32::from(dst[o + 3]) / 255.0;
        let cs = Rgb::new(
            f32::from(src[o]) / 255.0,
            f32::from(src[o + 1]) / 255.0,
            f32::from(src[o + 2]) / 255.0,
        );
        let cb = if da > 0.0 {
            Rgb::new(
                f32::from(dst[o]) / 255.0,
                f32::from(dst[o + 1]) / 255.0,
                f32::from(dst[o + 2]) / 255.0,
            )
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
        dst[o] = (cr * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 1] = (cg * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 2] = (cb_out * 255.0).round().clamp(0.0, 255.0) as u8;
        dst[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::paint::tip::BrushTip;
    use crate::paint::{stamp_dab, PaintColor};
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
}