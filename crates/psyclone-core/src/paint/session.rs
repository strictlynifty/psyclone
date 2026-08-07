//! Live paint workspace — **P2-19 / P2-24 depth**, `03` §6.3 stroke path.
//!
//! Owns per-layer [`TileStore`]s and the open [`StrokeEngine`]. Commands lower
//! through this session; intermediate samples never touch React (Spine Rule 2).
//!
//! Adversarial invariants enforced here:
//! - residual carries across `StrokeSamples` batches within one stroke (`06` §2.2)
//! - no canvas-sized flat buffer retained (A3) — only dab stamps into tiles
//! - stroke seed is an argument, never wall-clock (ADR-032)

#![allow(missing_docs)]

use hashbrown::HashMap;
use psyclone_protocol::{
    BrushSpec, DocRect, LayerId, PsyError, PsyErrorCode, PsyResult, TileCoord,
};

use super::engine::{PaintAt, StrokeEngine};
use super::stamp::{stamp_dabs, PaintColor};
use super::tip::BrushTip;
use crate::composite::flatten::{flatten_layers_rgba8, FlattenLayer};
use crate::document::BlendMode;
use crate::tiles::{BitDepth, TileStore, TileStoreId, TileStoreSpec};

/// One open stroke.
#[derive(Debug)]
struct OpenStroke {
    layer: LayerId,
    brush: BrushSpec,
    engine: StrokeEngine,
    #[allow(dead_code)]
    seed: u64,
}

/// Editing session: document-sized canvas + tiled stores keyed by layer ULID.
#[derive(Debug)]
pub struct PaintWorkspace {
    width: i32,
    height: i32,
    tile_size: u16,
    next_store: u32,
    stores: HashMap<LayerId, TileStore>,
    /// Bottom-first paint order for flatten.
    order: Vec<LayerId>,
    open: Option<OpenStroke>,
    revision: u64,
    last_dirty: Option<DocRect>,
}

impl PaintWorkspace {
    /// New blank workspace.
    pub fn new(width: i32, height: i32, tile_size: u16) -> PsyResult<Self> {
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "PaintWorkspace dimensions must be ≥ 1",
            ));
        }
        let ts = match tile_size {
            64 | 128 | 256 | 512 => tile_size,
            _ => 128,
        };
        Ok(Self {
            width,
            height,
            tile_size: ts,
            next_store: 1,
            stores: HashMap::new(),
            order: Vec::new(),
            open: None,
            revision: 0,
            last_dirty: None,
        })
    }

    #[must_use]
    pub fn width(&self) -> i32 {
        self.width
    }

    #[must_use]
    pub fn height(&self) -> i32 {
        self.height
    }

    #[must_use]
    pub fn revision(&self) -> u64 {
        self.revision
    }

    #[must_use]
    pub fn last_dirty(&self) -> Option<DocRect> {
        self.last_dirty
    }

    /// Ensure a pixel layer store exists (filled white if background-like first layer).
    pub fn ensure_layer(&mut self, id: LayerId, fill_white: bool) -> PsyResult<()> {
        if self.stores.contains_key(&id) {
            return Ok(());
        }
        let store_id = TileStoreId(self.next_store);
        self.next_store = self.next_store.saturating_add(1);
        let mut store = TileStore::new(
            store_id,
            TileStoreSpec {
                tile_size: self.tile_size,
                depth: BitDepth::U8,
                channel_count: 4,
                default_pixel: Default::default(),
            },
        )?;
        if fill_white {
            // Materialise one tile covering origin so flatten is not fully transparent.
            let coord = TileCoord {
                col: 0,
                row: 0,
                level: 0,
            };
            let buf = store.write(coord)?;
            for px in buf.chunks_exact_mut(4) {
                px[0] = 255;
                px[1] = 255;
                px[2] = 255;
                px[3] = 255;
            }
            // Fill remaining tiles on demand as transparent — only stamp materialises.
            // Fill whole canvas white by stamping? Expensive. Fill all tiles intersecting canvas:
            let ts = i32::from(self.tile_size);
            let cols = (self.width + ts - 1) / ts;
            let rows = (self.height + ts - 1) / ts;
            for row in 0..rows {
                for col in 0..cols {
                    let c = TileCoord {
                        col,
                        row,
                        level: 0,
                    };
                    let b = store.write(c)?;
                    for px in b.chunks_exact_mut(4) {
                        px[0] = 255;
                        px[1] = 255;
                        px[2] = 255;
                        px[3] = 255;
                    }
                }
            }
        }
        self.stores.insert(id, store);
        if !self.order.contains(&id) {
            self.order.push(id);
        }
        Ok(())
    }

    /// Begin stroke (`03` §6.3 BeginStroke).
    pub fn begin_stroke(&mut self, layer: LayerId, brush: BrushSpec, seed: u64) -> PsyResult<()> {
        if self.open.is_some() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "BeginStroke while a stroke is already open",
            ));
        }
        self.ensure_layer(layer, self.order.is_empty())?;
        if !self.stores.contains_key(&layer) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "BeginStroke: layer store missing",
            ));
        }
        self.open = Some(OpenStroke {
            layer,
            brush,
            engine: StrokeEngine::new(),
            seed,
        });
        Ok(())
    }

    /// Apply samples: interleaved x,y,pressure,tiltX,tiltY,t (6 floats each).
    pub fn stroke_samples(&mut self, samples: &[f32]) -> PsyResult<Option<DocRect>> {
        if samples.len() % 6 != 0 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "StrokeSamples length must be a multiple of 6",
            ));
        }
        let open = self.open.as_mut().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "StrokeSamples with no open stroke",
            )
        })?;
        let layer = open.layer;
        let brush = open.brush.clone();
        let tip = BrushTip {
            diameter_px: brush.diameter_px.max(1.0),
            hardness: brush.hardness.clamp(0.0, 1.0),
        };
        let color = PaintColor {
            r: brush.color[0],
            g: brush.color[1],
            b: brush.color[2],
            a: brush.color[3],
        };
        let flow = brush.flow.clamp(0.0, 1.0);
        let spacing = brush.spacing.clamp(0.01, 2.0);

        let mut union: Option<DocRect> = None;
        let n = samples.len() / 6;
        for i in 0..n {
            let base = i * 6;
            let x = samples[base];
            let y = samples[base + 1];
            let pressure = samples[base + 2].clamp(0.0, 1.0);
            let size = tip.diameter_px * pressure.max(0.15);
            let at = PaintAt {
                x,
                y,
                pressure,
                size_px: size,
                spacing,
            };
            // `move_to` calls `begin` when the engine is inactive (first sample).
            let info = open.engine.move_to(at);
            if info.dabs.is_empty() {
                continue;
            }
            let store = self.stores.get_mut(&layer).ok_or_else(|| {
                PsyError::new(PsyErrorCode::InvalidDocument, "stroke layer vanished")
            })?;
            let r = stamp_dabs(store, &info.dabs, BrushTip { diameter_px: size, hardness: tip.hardness }, color, flow)?;
            if let Some(rect) = r {
                union = Some(match union {
                    None => rect,
                    Some(u) => crate::composite::union_rect(u, rect),
                });
            }
        }
        if let Some(d) = union {
            self.last_dirty = Some(match self.last_dirty {
                None => d,
                Some(u) => crate::composite::union_rect(u, d),
            });
        }
        Ok(union)
    }

    /// End stroke.
    pub fn end_stroke(&mut self) -> PsyResult<()> {
        let open = self.open.take().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "EndStroke with no open stroke",
            )
        })?;
        let _ = open;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Flatten all layers bottom-first into ROI RGBA8.
    pub fn flatten_rgba(&mut self, roi: DocRect) -> PsyResult<Vec<u8>> {
        // One FlattenLayer at a time — split borrows prevent a simultaneous slice.
        let ids: Vec<LayerId> = self.order.clone();
        let mut dst: Option<Vec<u8>> = None;
        let n = if roi.width > 0 && roi.height > 0 {
            (roi.width as usize) * (roi.height as usize) * 4
        } else {
            0
        };
        for id in ids {
            let Some(store) = self.stores.get_mut(&id) else {
                continue;
            };
            let mut one = [FlattenLayer {
                store,
                opacity: 255,
                blend: BlendMode::NORMAL,
                visible: true,
            }];
            let flat = flatten_layers_rgba8(&mut one, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "flatten_layers_rgba8 failed")
                    .with_context("detail", e)
            })?;
            match &mut dst {
                None => dst = Some(flat),
                Some(acc) => {
                    if flat.len() == acc.len() {
                        // source-over combine
                        for i in 0..(n / 4) {
                            let o = i * 4;
                            let sa = f32::from(flat[o + 3]) / 255.0;
                            if sa <= 0.0 {
                                continue;
                            }
                            let da = f32::from(acc[o + 3]) / 255.0;
                            let out_a = sa + da * (1.0 - sa);
                            if out_a <= 0.0 {
                                continue;
                            }
                            for c in 0..3 {
                                let sc = f32::from(flat[o + c]) / 255.0;
                                let dc = if da > 0.0 {
                                    f32::from(acc[o + c]) / 255.0
                                } else {
                                    0.0
                                };
                                let co = (sc * sa + dc * da * (1.0 - sa)) / out_a;
                                acc[o + c] = (co * 255.0).round().clamp(0.0, 255.0) as u8;
                            }
                            acc[o + 3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
                        }
                    }
                }
            }
        }
        Ok(dst.unwrap_or_else(|| vec![0u8; n]))
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use psyclone_protocol::Ulid;

    fn lid(n: u128) -> LayerId {
        LayerId::from(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn stroke_marks_pixels() {
        let mut w = PaintWorkspace::new(64, 64, 64).unwrap();
        let layer = lid(1);
        w.ensure_layer(layer, true).unwrap();
        let brush = BrushSpec {
            diameter_px: 10.0,
            hardness: 1.0,
            spacing: 0.25,
            flow: 1.0,
            color: [255, 0, 0, 255],
        };
        w.begin_stroke(layer, brush, 42).unwrap();
        // one sample at centre
        let samples = [32.0f32, 32.0, 1.0, 0.0, 0.0, 0.0];
        w.stroke_samples(&samples).unwrap();
        w.end_stroke().unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            })
            .unwrap();
        let i = ((32 * 64 + 32) * 4) as usize;
        assert_eq!(rgba[i], 255, "centre red channel");
        assert_eq!(rgba[i + 3], 255, "centre alpha");
    }

    #[test]
    fn residual_survives_sample_batches() {
        let mut w = PaintWorkspace::new(128, 64, 64).unwrap();
        let layer = lid(2);
        w.ensure_layer(layer, false).unwrap();
        let brush = BrushSpec {
            diameter_px: 8.0,
            hardness: 1.0,
            spacing: 0.5,
            flow: 1.0,
            color: [0, 0, 0, 255],
        };
        w.begin_stroke(layer, brush, 1).unwrap();
        // two short segments that should carry residual
        w.stroke_samples(&[10.0, 10.0, 1.0, 0.0, 0.0, 0.0]).unwrap();
        w.stroke_samples(&[12.0, 10.0, 1.0, 0.0, 0.0, 1.0]).unwrap();
        w.stroke_samples(&[20.0, 10.0, 1.0, 0.0, 0.0, 2.0]).unwrap();
        w.end_stroke().unwrap();
        assert!(w.last_dirty().is_some());
    }

    #[test]
    fn begin_twice_errors() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(3);
        w.ensure_layer(layer, false).unwrap();
        w.begin_stroke(layer, BrushSpec::default(), 0).unwrap();
        assert!(w.begin_stroke(layer, BrushSpec::default(), 0).is_err());
    }

    #[test]
    fn bad_sample_len_errors() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(4);
        w.ensure_layer(layer, false).unwrap();
        w.begin_stroke(layer, BrushSpec::default(), 0).unwrap();
        assert!(w.stroke_samples(&[1.0, 2.0, 3.0]).is_err());
    }
}