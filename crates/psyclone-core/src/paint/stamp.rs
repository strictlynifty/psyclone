//! Dab stamp into tiled storage — **P2-19 depth / brush commit path**.
//!
//! Stamps a round tip into [`TileStore`] with source-over (straight alpha).
//! Uses only dab-sized working area (A3), never a canvas-sized flat buffer.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use psyclone_protocol::{DocRect, PsyResult, TileCoord};

use super::tip::{BrushTip, falloff};
use crate::tiles::{BitDepth, TileStore};

/// Bytes per RGBA pixel for a store depth (U8=4, U16=8).
#[inline]
fn rgba_stride(depth: BitDepth) -> usize {
    4 * depth.bytes_per_sample()
}

/// Read one straight RGBA pixel as 0..255 u8 (quantizes U16).
#[inline]
pub(crate) fn read_rgba_u8(buf: &[u8], pixel_index: usize, depth: BitDepth) -> [u8; 4] {
    let stride = rgba_stride(depth);
    let i = pixel_index * stride;
    match depth {
        BitDepth::U8 => {
            if i + 3 < buf.len() {
                [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]]
            } else {
                [0; 4]
            }
        }
        BitDepth::U16 => {
            let mut out = [0u8; 4];
            for c in 0..4 {
                let o = i + c * 2;
                if o + 1 < buf.len() {
                    let v = u16::from_le_bytes([buf[o], buf[o + 1]]);
                    out[c] = crate::tiles::quantize_u16_channel(v);
                }
            }
            out
        }
        BitDepth::F32 => {
            // Quantize linear float 0..=1 (or wider) to display u8 for stamp math / present.
            let mut out = [0u8; 4];
            for c in 0..4 {
                let o = i + c * 4;
                if o + 3 < buf.len() {
                    let v = f32::from_le_bytes([buf[o], buf[o + 1], buf[o + 2], buf[o + 3]]);
                    out[c] = (v.clamp(0.0, 1.0) * 255.0).round() as u8;
                }
            }
            out
        }
    }
}

/// Write one straight RGBA pixel from 0..255 u8 (expands to U16 / F32).
#[inline]
pub(crate) fn write_rgba_u8(buf: &mut [u8], pixel_index: usize, depth: BitDepth, rgba: [u8; 4]) {
    let stride = rgba_stride(depth);
    let i = pixel_index * stride;
    match depth {
        BitDepth::U8 => {
            if i + 3 < buf.len() {
                buf[i] = rgba[0];
                buf[i + 1] = rgba[1];
                buf[i + 2] = rgba[2];
                buf[i + 3] = rgba[3];
            }
        }
        BitDepth::U16 => {
            for c in 0..4 {
                let o = i + c * 2;
                if o + 1 < buf.len() {
                    let v = crate::tiles::expand_u8_channel(rgba[c]);
                    let le = v.to_le_bytes();
                    buf[o] = le[0];
                    buf[o + 1] = le[1];
                }
            }
        }
        BitDepth::F32 => {
            // Store as 0..=1 f32 LE (paint-host interactive path; present still RGBA8).
            for c in 0..4 {
                let o = i + c * 4;
                if o + 3 < buf.len() {
                    let f = f32::from(rgba[c]) / 255.0;
                    let le = f.to_le_bytes();
                    buf[o] = le[0];
                    buf[o + 1] = le[1];
                    buf[o + 2] = le[2];
                    buf[o + 3] = le[3];
                }
            }
        }
    }
}

/// Paint colour (straight sRGB 0..=255).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct PaintColor {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

impl Default for PaintColor {
    fn default() -> Self {
        Self {
            r: 0,
            g: 0,
            b: 0,
            a: 255,
        }
    }
}

/// Stamp one dab at document position into the store.
///
/// When `erase` is true, coverage **reduces** destination alpha (eraser).
/// Returns the dirty rect (document space) covering the dab support.
pub fn stamp_dab(
    store: &mut TileStore,
    cx: f32,
    cy: f32,
    tip: BrushTip,
    color: PaintColor,
    flow: f32,
    erase: bool,
) -> PsyResult<DocRect> {
    let diameter = tip.diameter_px.max(1.0);
    let radius = diameter * 0.5;
    let flow = flow.clamp(0.0, 1.0);
    let r_ceil = radius.ceil() as i32 + 1;
    let x0 = (cx.floor() as i32) - r_ceil;
    let y0 = (cy.floor() as i32) - r_ceil;
    let x1 = (cx.ceil() as i32) + r_ceil;
    let y1 = (cy.ceil() as i32) + r_ceil;

    let tile = i32::from(store.tile_size());
    let col0 = x0.div_euclid(tile);
    let row0 = y0.div_euclid(tile);
    let col1 = x1.div_euclid(tile);
    let row1 = y1.div_euclid(tile);

    let depth = store.depth();
    for row in row0..=row1 {
        for col in col0..=col1 {
            let coord = TileCoord { col, row, level: 0 };
            let buf = store.write(coord)?;
            let ts = tile;
            let origin_x = col * ts;
            let origin_y = row * ts;
            for ly in 0..ts {
                for lx in 0..ts {
                    let dx = (origin_x + lx) as f32 + 0.5 - cx;
                    let dy = (origin_y + ly) as f32 + 0.5 - cy;
                    let dist = (dx * dx + dy * dy).sqrt();
                    let rn = dist / radius;
                    if rn >= 1.0 {
                        continue;
                    }
                    let cov = falloff(rn, tip.hardness) * flow * (f32::from(color.a) / 255.0);
                    if cov <= 0.0 {
                        continue;
                    }
                    let px = (ly * ts + lx) as usize;
                    let sa = cov.clamp(0.0, 1.0);
                    let dst = read_rgba_u8(buf, px, depth);
                    let da = f32::from(dst[3]) / 255.0;
                    if erase {
                        // Destination-out: punch alpha by coverage.
                        let out_a = da * (1.0 - sa);
                        if out_a <= 1e-4 {
                            write_rgba_u8(buf, px, depth, [0, 0, 0, 0]);
                        } else {
                            let mut n = dst;
                            n[3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
                            write_rgba_u8(buf, px, depth, n);
                        }
                        continue;
                    }
                    // Straight source-over
                    let out_a = sa + da * (1.0 - sa);
                    if out_a <= 0.0 {
                        continue;
                    }
                    let mut out = [0u8; 4];
                    for c in 0..3 {
                        let sc = f32::from([color.r, color.g, color.b][c]) / 255.0;
                        let dc = if da > 0.0 {
                            f32::from(dst[c]) / 255.0
                        } else {
                            0.0
                        };
                        let co = (sc * sa + dc * da * (1.0 - sa)) / out_a;
                        out[c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
                    }
                    out[3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
                    write_rgba_u8(buf, px, depth, out);
                }
            }
        }
    }

    Ok(DocRect {
        x: x0,
        y: y0,
        width: (x1 - x0).max(0),
        height: (y1 - y0).max(0),
    })
}

/// Stamp a list of dab centres (e.g. from [`super::StrokeEngine`]).
pub fn stamp_dabs(
    store: &mut TileStore,
    dabs: &[(f32, f32)],
    tip: BrushTip,
    color: PaintColor,
    flow: f32,
    erase: bool,
) -> PsyResult<Option<DocRect>> {
    let mut union: Option<DocRect> = None;
    for &(x, y) in dabs {
        let r = stamp_dab(store, x, y, tip, color, flow, erase)?;
        union = Some(match union {
            None => r,
            Some(u) => crate::composite::union_rect(u, r),
        });
    }
    Ok(union)
}

/// Flatten a store's tiles that intersect `roi` into a straight RGBA8 buffer
/// of size `roi.width × roi.height` (clamped to ≥0).
///
/// **Always RGBA8 for present/export.** U16 stores are quantized on read (P5-09).
pub fn flatten_store_roi(store: &mut TileStore, roi: DocRect) -> PsyResult<Vec<u8>> {
    if roi.width <= 0 || roi.height <= 0 {
        return Ok(Vec::new());
    }
    let w = roi.width as usize;
    let h = roi.height as usize;
    let mut out = vec![0u8; w * h * 4];
    let tile = i32::from(store.tile_size());
    let depth = store.depth();
    let stride = rgba_stride(depth);
    let col0 = roi.x.div_euclid(tile);
    let row0 = roi.y.div_euclid(tile);
    let col1 = (roi.x + roi.width - 1).div_euclid(tile);
    let row1 = (roi.y + roi.height - 1).div_euclid(tile);

    for row in row0..=row1 {
        for col in col0..=col1 {
            let coord = TileCoord { col, row, level: 0 };
            let data = store.read(coord)?;
            let origin_x = col * tile;
            let origin_y = row * tile;
            let ts = tile as usize;
            // Copy intersection (quantize U16 → U8 for present path).
            for ly in 0..ts {
                let dy = origin_y + ly as i32;
                if dy < roi.y || dy >= roi.y + roi.height {
                    continue;
                }
                for lx in 0..ts {
                    let dx = origin_x + lx as i32;
                    if dx < roi.x || dx >= roi.x + roi.width {
                        continue;
                    }
                    let px = ly * ts + lx;
                    let ox = (dx - roi.x) as usize;
                    let oy = (dy - roi.y) as usize;
                    let di = (oy * w + ox) * 4;
                    if di + 3 >= out.len() {
                        continue;
                    }
                    let rgba = read_rgba_u8(&data.bytes, px, depth);
                    // Avoid unused when stride is checked — present uses rgba only.
                    let _ = stride;
                    out[di] = rgba[0];
                    out[di + 1] = rgba[1];
                    out[di + 2] = rgba[2];
                    out[di + 3] = rgba[3];
                }
            }
        }
    }
    Ok(out)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::tiles::{BitDepth, TileStore, TileStoreSpec};

    fn store() -> TileStore {
        TileStore::new(
            crate::tiles::TileStoreId(1),
            TileStoreSpec {
                tile_size: 64,
                depth: BitDepth::U8,
                channel_count: 4,
                default_pixel: Default::default(),
            },
        )
        .unwrap()
    }

    #[test]
    fn dab_marks_center() {
        let mut s = store();
        let tip = BrushTip {
            diameter_px: 10.0,
            hardness: 1.0,
        };
        let color = PaintColor {
            r: 255,
            g: 0,
            b: 0,
            a: 255,
        };
        stamp_dab(&mut s, 32.0, 32.0, tip, color, 1.0, false).unwrap();
        let flat = flatten_store_roi(
            &mut s,
            DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            },
        )
        .unwrap();
        let i = ((32 * 64 + 32) * 4) as usize;
        assert_eq!(flat[i], 255);
        assert_eq!(flat[i + 3], 255);
    }

    #[test]
    fn multi_dab_union() {
        let mut s = store();
        let tip = BrushTip {
            diameter_px: 4.0,
            hardness: 1.0,
        };
        let r = stamp_dabs(
            &mut s,
            &[(10.0, 10.0), (20.0, 10.0)],
            tip,
            PaintColor::default(),
            1.0,
            false,
        )
        .unwrap()
        .unwrap();
        assert!(r.width >= 10);
    }

    #[test]
    fn erase_reduces_alpha() {
        let mut s = store();
        let tip = BrushTip {
            diameter_px: 16.0,
            hardness: 1.0,
        };
        let color = PaintColor {
            r: 0,
            g: 0,
            b: 255,
            a: 255,
        };
        stamp_dab(&mut s, 32.0, 32.0, tip, color, 1.0, false).unwrap();
        stamp_dab(&mut s, 32.0, 32.0, tip, color, 1.0, true).unwrap();
        let flat = flatten_store_roi(
            &mut s,
            DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            },
        )
        .unwrap();
        let i = ((32 * 64 + 32) * 4) as usize;
        assert_eq!(flat[i + 3], 0, "erase should clear centre alpha");
    }
}
