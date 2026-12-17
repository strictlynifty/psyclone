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
// Paint command handlers in this module are entry points from the JSON protocol;
// their parameter lists mirror the schema (brush params, dynamics, dab position,
// colour, blend) and splitting them into structs just moves the parameter list
// from the function signature to the call site.
#![allow(clippy::too_many_arguments)]

use hashbrown::HashMap;
use psyclone_protocol::{
    BrushSpec, DocRect, LayerId, PsyError, PsyErrorCode, PsyResult, TileCoord,
};

use super::engine::{PaintAt, StrokeEngine};
use super::stamp::{read_rgba_u8, stamp_dabs, write_rgba_u8, PaintColor};
use super::tip::BrushTip;
use crate::composite::flatten::composite_layer_over_rgba8;
use crate::document::{AdjustmentParams, BlendMode};
use crate::document::resample::{self, ResampleMode};
use crate::filters::adjust::{build_lut, RgbLut};
use crate::filters::{apply_filter_rgba8, KernelId};
use crate::paint::flatten_store_roi;
use crate::select::advanced::{
    border_selection, colour_range_mask_samples_localized, colour_range_preset_mask,
    contract_selection_ex, expand_selection_ex, feather_selection, grow_colour_contiguous,
    quick_select_expand, similar_selection, soft_selection_edge, smooth_selection,
    ColourRangePreset,
};
use crate::select::contour::{contour_segments_u8, no_pixels_above_half};
use crate::select::mask::inverse_coverage;
use crate::style::apply::{apply_layer_style_rgba8_with_pattern, StylePatternBind};
use crate::vector::{
    path_to_selection, polyline_to_path, selection_to_path, CoverageBuffer, PathData, Subpath,
};
use crate::style::engine::LayerStyle;
use crate::style::glow::OuterGlowParams;
use crate::style::ops::GlobalLight;
use crate::style::overlay::ColorOverlayParams;
use crate::style::shadow::DropShadowParams;
use crate::style::stroke::StrokeParams;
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

/// Smart-object placement (rendered box) — separate from retained source (**P3-09**).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SmartPlacement {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    /// Clockwise degrees around box centre.
    pub rotation_deg: f32,
}

/// Editing session: document-sized canvas + tiled stores keyed by layer ULID.
#[derive(Debug)]
pub struct PaintWorkspace {
    width: i32,
    height: i32,
    tile_size: u16,
    /// Working bit depth for new layer stores (**P5-09**). Default U8.
    working_depth: BitDepth,
    next_store: u32,
    stores: HashMap<LayerId, TileStore>,
    /// Bottom-first paint order for flatten.
    order: Vec<LayerId>,
    /// Per-layer visibility for flatten (DocTree SetLayerVisible sync).
    visible: HashMap<LayerId, bool>,
    /// Per-layer opacity 0..=255 (PSD / SetLayerBlend).
    opacity: HashMap<LayerId, u8>,
    /// Per-layer fill opacity 0..=255 (PSD). Scales **pixels** before styles;
    /// does **not** scale layer effects (`05` §12.2 / `fill_scales_effects`).
    fill_opacity: HashMap<LayerId, u8>,
    /// Per-layer blend mode (PSD 4-char wire key).
    blend: HashMap<LayerId, BlendMode>,
    /// Clip-to-base (PSD clipping bit) — clipped layers mask to the base below.
    clipping: HashMap<LayerId, bool>,
    /// Per-layer style stack applied on flatten (**P3-01…P3-07** CPU path).
    styles: HashMap<LayerId, LayerStyle>,
    /// Per-layer display name. Round-trips through `.psy`; UI-visible string.
    /// Absent entry means "no name assigned" — export uses `Layer{index}`.
    names: HashMap<LayerId, String>,
    open: Option<OpenStroke>,
    revision: u64,
    last_dirty: Option<DocRect>,
    /// Optional display LUT applied on flatten (P2-09 / P3-19 CPU path).
    display_lut: Option<RgbLut>,
    /// True when Invert display LUT is active (reported by WorkspaceInfo).
    invert_active: bool,
    /// Document-sized A8 selection mask (0 = unselected). Transient; not `.psy`.
    selection: Option<Vec<u8>>,
    /// Work path for Path ↔ Selection (**P3-14**). Transient; not `.psy` yet.
    work_path: Option<PathData>,
    /// Smart-object embedded source pixels (full-canvas straight RGBA8) keyed by
    /// layer — **P3-09**. Live tiles are the rendered result (transform/filters);
    /// this map holds the pre-effect body so filters can re-evaluate.
    so_sources: HashMap<LayerId, Vec<u8>>,
    /// Shared smart-filter mask (A8, full canvas) — **one per SO stack** (**P3-10**).
    /// Where mask is 0, the source body shows through; where 255, filtered result.
    so_filter_masks: HashMap<LayerId, Vec<u8>>,
    /// Placement of rendered SO content (source stays untransformed) (**P3-09**).
    so_placements: HashMap<LayerId, SmartPlacement>,
    /// Per-layer user mask (A8, full canvas) — **P1 layer mask / PSD channel −2**.
    /// Absent = no mask (fully revealed). 0 hides, 255 reveals; multiplies layer alpha.
    layer_masks: HashMap<LayerId, Vec<u8>>,
    /// Density (0..=255) + feather px per layer mask (`04` §7 Mask Parameters).
    layer_mask_meta: HashMap<LayerId, LayerMaskMeta>,
    /// Vector mask source path per layer (**P3-14**) — retained for re-raster / PSD vmsk.
    /// Rasterized A8 still lives in `layer_masks` for compositing.
    layer_vector_paths: HashMap<LayerId, PathData>,
    /// Document pattern table (**P3-30**).
    patterns: crate::document::PatternStore,
    /// Document-level alpha / spot channel planes (**P3-24**).
    /// Full-canvas A8; not TileStore-backed yet (structure + select/paint plane).
    extra_channels: HashMap<String, ExtraChannelPlane>,
    /// Pre-op layer RGBA for Edit ▸ Fade (**P3-26 / Edit Fade** stand-in).
    /// Captured before destructive filters / fills on one layer.
    fade_base: Option<(LayerId, Vec<u8>)>,
    /// Document global light for layer styles (**P3-07**, PSD IR 1037).
    global_light: GlobalLight,
}

/// Document-level extra channel (named alpha or spot plate) — **P3-24**.
#[derive(Debug, Clone)]
pub struct ExtraChannelPlane {
    /// Display name.
    pub name: String,
    /// `"alpha"` | `"spot"`.
    pub kind: String,
    /// Full-canvas A8 coverage (0 = empty, 255 = full).
    pub a8: Vec<u8>,
    /// Spot solidity 0..=100 (print plate strength); ignored for alpha.
    pub solidity: u8,
    /// Spot/overlay colour RGBA8 (straight).
    pub color: [u8; 4],
}

/// User mask parameters (density multiplies mask; feather softens edges).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LayerMaskMeta {
    /// 0 = ignore mask, 255 = full strength (PSD density byte).
    pub density: u8,
    /// Soft edge radius in document pixels (0 = hard).
    pub feather: f32,
}

impl Default for LayerMaskMeta {
    fn default() -> Self {
        Self {
            density: 255,
            feather: 0.0,
        }
    }
}

/// Fill a tile buffer solid opaque white at `depth`.
fn fill_white_rgba(buf: &mut [u8], depth: BitDepth) {
    match depth {
        BitDepth::U8 => {
            for px in buf.chunks_exact_mut(4) {
                px[0] = 255;
                px[1] = 255;
                px[2] = 255;
                px[3] = 255;
            }
        }
        BitDepth::U16 => {
            for px in buf.chunks_exact_mut(8) {
                for c in 0..4 {
                    let le = 65535u16.to_le_bytes();
                    px[c * 2] = le[0];
                    px[c * 2 + 1] = le[1];
                }
            }
        }
        BitDepth::F32 => {
            // Opaque white as 1.0 f32 LE per channel.
            for px in buf.chunks_exact_mut(16) {
                for c in 0..4 {
                    let le = 1.0f32.to_le_bytes();
                    px[c * 4] = le[0];
                    px[c * 4 + 1] = le[1];
                    px[c * 4 + 2] = le[2];
                    px[c * 4 + 3] = le[3];
                }
            }
        }
    }
}

/// Convert tile payload between U8 / U16 / F32 RGBA (same pixel count).
fn convert_tile_bytes(src: &[u8], dst: &mut [u8], from: BitDepth, to: BitDepth) {
    if from == to {
        let n = src.len().min(dst.len());
        dst[..n].copy_from_slice(&src[..n]);
        return;
    }
    let n_px = match from {
        BitDepth::U8 => src.len() / 4,
        BitDepth::U16 => src.len() / 8,
        BitDepth::F32 => src.len() / 16,
    };
    let out_px = match to {
        BitDepth::U8 => dst.len() / 4,
        BitDepth::U16 => dst.len() / 8,
        BitDepth::F32 => dst.len() / 16,
    };
    let count = n_px.min(out_px);
    for i in 0..count {
        let mut rgba = [0u8; 4];
        match from {
            BitDepth::U8 => {
                let b = i * 4;
                if b + 3 < src.len() {
                    rgba = [src[b], src[b + 1], src[b + 2], src[b + 3]];
                }
            }
            BitDepth::U16 => {
                for c in 0..4 {
                    let o = i * 8 + c * 2;
                    let v = if o + 1 < src.len() {
                        u16::from_le_bytes([src[o], src[o + 1]])
                    } else {
                        0
                    };
                    rgba[c] = crate::tiles::quantize_u16_channel(v);
                }
            }
            BitDepth::F32 => {
                for c in 0..4 {
                    let o = i * 16 + c * 4;
                    if o + 3 < src.len() {
                        let f = f32::from_le_bytes([
                            src[o],
                            src[o + 1],
                            src[o + 2],
                            src[o + 3],
                        ]);
                        rgba[c] = (f.clamp(0.0, 1.0) * 255.0).round() as u8;
                    }
                }
            }
        }
        match to {
            BitDepth::U8 => {
                let b = i * 4;
                if b + 3 < dst.len() {
                    dst[b] = rgba[0];
                    dst[b + 1] = rgba[1];
                    dst[b + 2] = rgba[2];
                    dst[b + 3] = rgba[3];
                }
            }
            BitDepth::U16 => {
                for c in 0..4 {
                    let o = i * 8 + c * 2;
                    if o + 1 < dst.len() {
                        let v = crate::tiles::expand_u8_channel(rgba[c]);
                        let le = v.to_le_bytes();
                        dst[o] = le[0];
                        dst[o + 1] = le[1];
                    }
                }
            }
            BitDepth::F32 => {
                for c in 0..4 {
                    let o = i * 16 + c * 4;
                    if o + 3 < dst.len() {
                        let f = f32::from(rgba[c]) / 255.0;
                        let le = f.to_le_bytes();
                        dst[o] = le[0];
                        dst[o + 1] = le[1];
                        dst[o + 2] = le[2];
                        dst[o + 3] = le[3];
                    }
                }
            }
        }
    }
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
            working_depth: BitDepth::U8,
            next_store: 1,
            stores: HashMap::new(),
            order: Vec::new(),
            visible: HashMap::new(),
            opacity: HashMap::new(),
            fill_opacity: HashMap::new(),
            blend: HashMap::new(),
            clipping: HashMap::new(),
            styles: HashMap::new(),
            names: HashMap::new(),
            open: None,
            revision: 0,
            last_dirty: None,
            display_lut: None,
            invert_active: false,
            selection: None,
            work_path: None,
            so_sources: HashMap::new(),
            so_filter_masks: HashMap::new(),
            so_placements: HashMap::new(),
            layer_masks: HashMap::new(),
            layer_mask_meta: HashMap::new(),
            layer_vector_paths: HashMap::new(),
            patterns: crate::document::PatternStore::new(),
            extra_channels: HashMap::new(),
            fade_base: None,
            global_light: GlobalLight::default(),
        })
    }

    /// Create or replace a document-level alpha/spot channel plane (**P3-24**).
    ///
    /// `kind`: `"alpha"` | `"spot"`. Empty plane is all zeros (hide).
    pub fn upsert_extra_channel(
        &mut self,
        id: &str,
        name: &str,
        kind: &str,
        solidity: u8,
        color: [u8; 4],
    ) -> PsyResult<()> {
        if id.is_empty() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "UpsertExtraChannel: empty id",
            ));
        }
        let k = match kind {
            "alpha" | "spot" => kind.to_string(),
            _ => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "UpsertExtraChannel: kind must be alpha|spot",
                ));
            }
        };
        let need = (self.width as usize).saturating_mul(self.height as usize);
        let existing = self.extra_channels.get(id).map(|e| e.a8.clone());
        let a8 = existing.unwrap_or_else(|| vec![0u8; need]);
        let mut a8 = a8;
        if a8.len() != need {
            a8.resize(need, 0);
        }
        self.extra_channels.insert(
            id.to_string(),
            ExtraChannelPlane {
                name: name.to_string(),
                kind: k,
                a8,
                solidity: solidity.min(100),
                color,
            },
        );
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Delete a document-level extra channel.
    pub fn delete_extra_channel(&mut self, id: &str) -> PsyResult<()> {
        if self.extra_channels.remove(id).is_none() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "DeleteExtraChannel: not found",
            ));
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Copy current selection into an extra channel plane (creates if needed).
    pub fn selection_to_extra_channel(
        &mut self,
        id: &str,
        name: &str,
        kind: &str,
    ) -> PsyResult<()> {
        let need = (self.width as usize).saturating_mul(self.height as usize);
        let mask = match self.selection.as_ref() {
            Some(s) if s.len() == need => s.clone(),
            Some(s) => {
                let mut m = vec![0u8; need];
                let n = need.min(s.len());
                m[..n].copy_from_slice(&s[..n]);
                m
            }
            None => vec![0u8; need],
        };
        let color = if kind == "spot" {
            [255, 0, 255, 255] // default magenta plate
        } else {
            [128, 128, 128, 255]
        };
        let sol = self
            .extra_channels
            .get(id)
            .map(|e| e.solidity)
            .unwrap_or(100);
        self.extra_channels.insert(
            id.to_string(),
            ExtraChannelPlane {
                name: name.to_string(),
                kind: if kind == "spot" {
                    "spot".into()
                } else {
                    "alpha".into()
                },
                a8: mask,
                solidity: sol,
                color,
            },
        );
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Load extra channel plane into the selection mask.
    pub fn extra_channel_to_selection(&mut self, id: &str, invert: bool) -> PsyResult<()> {
        let ch = self.extra_channels.get(id).ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ExtraChannelToSelection: not found",
            )
        })?;
        let mut mask = ch.a8.clone();
        if invert {
            for v in &mut mask {
                *v = 255u8.saturating_sub(*v);
            }
        }
        self.selection = Some(mask);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Set spot solidity (0..=100). No-op kind check beyond presence.
    pub fn set_extra_channel_solidity(&mut self, id: &str, solidity: u8) -> PsyResult<()> {
        let ch = self.extra_channels.get_mut(id).ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetExtraChannelSolidity: not found",
            )
        })?;
        ch.solidity = solidity.min(100);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Soft circular dab on an extra channel plane (paint-into-channel).
    pub fn paint_extra_channel_dab(
        &mut self,
        id: &str,
        x: f32,
        y: f32,
        radius: f32,
        value: u8,
    ) -> PsyResult<()> {
        let need = (self.width as usize).saturating_mul(self.height as usize);
        let ch = self.extra_channels.get_mut(id).ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "PaintExtraChannelDab: not found",
            )
        })?;
        if ch.a8.len() != need {
            ch.a8.resize(need, 0);
        }
        let r = radius.max(0.5);
        let r2 = r * r;
        let w = self.width;
        let h = self.height;
        let x0 = ((x - r).floor() as i32).max(0);
        let y0 = ((y - r).floor() as i32).max(0);
        let x1 = ((x + r).ceil() as i32).min(w - 1);
        let y1 = ((y + r).ceil() as i32).min(h - 1);
        for py in y0..=y1 {
            for px in x0..=x1 {
                let dx = px as f32 + 0.5 - x;
                let dy = py as f32 + 0.5 - y;
                let d2 = dx * dx + dy * dy;
                if d2 > r2 {
                    continue;
                }
                let t = 1.0 - (d2.sqrt() / r);
                let cov = (t * t * f32::from(value)).round().clamp(0.0, 255.0) as u8;
                let i = (py as usize) * (w as usize) + (px as usize);
                if value >= 128 {
                    ch.a8[i] = ch.a8[i].max(cov);
                } else {
                    // Erase toward 0 when value is low.
                    let erase = (t * t * f32::from(255u8.saturating_sub(value)))
                        .round()
                        .clamp(0.0, 255.0) as u8;
                    ch.a8[i] = ch.a8[i].saturating_sub(erase);
                }
            }
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Whether an extra channel id exists.
    pub fn has_extra_channel(&self, id: &str) -> bool {
        self.extra_channels.contains_key(id)
    }

    /// Export full-canvas A8 for an extra channel (**P3-24** overlay / PSD).
    ///
    /// Returns `(name, kind, solidity, color_rgba, a8)` or `None` if missing.
    pub fn export_extra_channel(
        &self,
        id: &str,
    ) -> Option<(String, String, u8, [u8; 4], Vec<u8>)> {
        let ch = self.extra_channels.get(id)?;
        Some((
            ch.name.clone(),
            ch.kind.clone(),
            ch.solidity,
            ch.color,
            ch.a8.clone(),
        ))
    }

    /// List extra channel ids (stable order by id string) for PSD export.
    ///
    /// Each entry: `(id, name, kind, solidity, color_rgba)`.
    pub fn list_extra_channels(&self) -> Vec<(String, String, String, u8, [u8; 4])> {
        let mut keys: Vec<&String> = self.extra_channels.keys().collect();
        keys.sort();
        keys.into_iter()
            .filter_map(|id| {
                let ch = self.extra_channels.get(id)?;
                Some((
                    id.clone(),
                    ch.name.clone(),
                    ch.kind.clone(),
                    ch.solidity,
                    ch.color,
                ))
            })
            .collect()
    }

    /// Replace A8 plane for an existing extra channel (PSD open path).
    pub fn set_extra_channel_a8(&mut self, id: &str, a8: &[u8]) -> PsyResult<()> {
        let need = (self.width as usize).saturating_mul(self.height as usize);
        let ch = self.extra_channels.get_mut(id).ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetExtraChannelA8: not found",
            )
        })?;
        let mut plane = vec![0u8; need];
        let n = need.min(a8.len());
        plane[..n].copy_from_slice(&a8[..n]);
        ch.a8 = plane;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Document global light (angle / altitude degrees).
    #[must_use]
    pub fn global_light(&self) -> GlobalLight {
        self.global_light
    }

    /// Set global light for style effects that opt into it (**P3-07**).
    pub fn set_global_light(&mut self, angle_deg: f32, altitude_deg: f32) {
        self.global_light = GlobalLight {
            angle_deg: angle_deg.rem_euclid(360.0),
            altitude_deg: altitude_deg.clamp(0.0, 90.0),
        };
        self.revision = self.revision.saturating_add(1);
    }

    /// Whether the layer has a user mask.
    #[must_use]
    pub fn has_layer_mask(&self, id: LayerId) -> bool {
        self.layer_masks.contains_key(&id)
    }

    /// Bake layer styles into pixels and remove the style stack (**P3-31**).
    ///
    /// Exterior effects (drop shadow, etc.) become leaf ink; subsequent Flatten
    /// no longer re-applies the style.
    pub fn rasterize_layer_style(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "RasterizeLayerStyle: missing layer",
            ));
        }
        if !self.styles.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "RasterizeLayerStyle: no style on layer",
            ));
        }
        let (_l, _t, w, h, rgba) = self.export_layer_rgba(id, false)?;
        if w != self.width || h != self.height || rgba.len() < (self.width as usize) * (self.height as usize) * 4 {
            return Err(PsyError::new(
                PsyErrorCode::Internal,
                "RasterizeLayerStyle: unexpected export size",
            ));
        }
        self.reload_layer_rgba(id, &rgba)?;
        self.styles.remove(&id);
        self.last_dirty = Some(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        });
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Serialize paint-host layer style to JSON for PSD `psyS` snapshot export.
    /// Returns `None` when no style is stored or style is empty/disabled with no effects.
    pub fn export_layer_style_json(&self, id: LayerId) -> Option<String> {
        let st = self.styles.get(&id)?;
        let empty = !st.enabled
            || (st.drop_shadow.is_empty()
                && st.inner_shadow.is_empty()
                && st.outer_glow.is_none()
                && st.inner_glow.is_none()
                && st.satin.is_none()
                && st.color_overlay.is_empty()
                && st.gradient_overlay.is_empty()
                && st.pattern_overlay.is_none()
                && st.stroke.is_empty()
                && st.bevel_emboss.is_none());
        // Still export enabled empty master? Prefer any stored style object.
        if empty && st.scale == 100.0 {
            // Check if it's truly default
            let def = LayerStyle::default();
            if st == &def {
                return None;
            }
        }
        serde_json::to_string(st).ok()
    }

    /// Restore style from JSON (ingest of `psyS` tagged block).
    pub fn import_layer_style_json(&mut self, id: LayerId, json: &str) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ImportLayerStyle: missing layer",
            ));
        }
        let st: LayerStyle = serde_json::from_str(json).map_err(|e| {
            PsyError::new(PsyErrorCode::InvalidDocument, "ImportLayerStyle: bad JSON")
                .with_context("detail", e.to_string())
        })?;
        self.styles.insert(id, st);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Mask density/feather (defaults if mask exists without explicit meta).
    #[must_use]
    pub fn layer_mask_meta(&self, id: LayerId) -> LayerMaskMeta {
        self.layer_mask_meta
            .get(&id)
            .copied()
            .unwrap_or_default()
    }

    fn ensure_mask_meta(&mut self, id: LayerId) {
        self.layer_mask_meta.entry(id).or_default();
    }

    /// Set density (0..=255) and feather px on an existing or new mask meta.
    pub fn set_layer_mask_params(
        &mut self,
        id: LayerId,
        density: Option<u8>,
        feather: Option<f32>,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetLayerMaskParams: missing layer",
            ));
        }
        let m = self.layer_mask_meta.entry(id).or_default();
        if let Some(d) = density {
            m.density = d;
        }
        if let Some(f) = feather {
            m.feather = f.clamp(0.0, 64.0);
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Replace layer mask with full-canvas A8 (`len == width*height`). 255 = reveal.
    pub fn set_layer_mask_a8(&mut self, id: LayerId, a8: &[u8]) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetLayerMask: missing layer",
            ));
        }
        let need = (self.width as usize).saturating_mul(self.height as usize);
        if a8.len() != need {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetLayerMask: A8 length must equal width×height",
            ));
        }
        self.layer_masks.insert(id, a8.to_vec());
        self.ensure_mask_meta(id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Copy current selection into the layer's user mask (creates if needed).
    /// No selection → reveal-all mask (255).
    pub fn selection_to_layer_mask(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SelectionToLayerMask: missing layer",
            ));
        }
        let need = (self.width as usize).saturating_mul(self.height as usize);
        let mask = match self.selection.as_ref() {
            Some(sel) if sel.len() == need => sel.clone(),
            _ => vec![255u8; need],
        };
        self.layer_masks.insert(id, mask);
        self.ensure_mask_meta(id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Remove user mask (layer fully revealed).
    pub fn clear_layer_mask(&mut self, id: LayerId) -> PsyResult<()> {
        self.layer_masks.remove(&id);
        self.layer_mask_meta.remove(&id);
        self.layer_vector_paths.remove(&id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Reveal All: create/replace user mask filled with 255.
    pub fn reveal_all_layer_mask(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "RevealAllLayerMask: missing layer",
            ));
        }
        let need = (self.width as usize).saturating_mul(self.height as usize);
        self.layer_masks.insert(id, vec![255u8; need]);
        self.ensure_mask_meta(id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Hide All: create/replace user mask filled with 0.
    pub fn hide_all_layer_mask(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "HideAllLayerMask: missing layer",
            ));
        }
        let need = (self.width as usize).saturating_mul(self.height as usize);
        self.layer_masks.insert(id, vec![0u8; need]);
        self.ensure_mask_meta(id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Apply mask into layer pixels (multiply alpha), then remove the mask.
    pub fn apply_layer_mask(&mut self, id: LayerId) -> PsyResult<()> {
        let Some(mask) = self.layer_masks.get(&id).cloned() else {
            return Ok(()); // no mask — no-op
        };
        let need = (self.width as usize).saturating_mul(self.height as usize);
        if mask.len() < need {
            return Err(PsyError::new(
                PsyErrorCode::Internal,
                "ApplyLayerMask: mask size mismatch",
            ));
        }
        let mut rgba = self.flatten_one(id)?;
        for i in 0..need {
            let o = i * 4 + 3;
            rgba[o] = ((u16::from(rgba[o]) * u16::from(mask[i])) / 255) as u8;
        }
        self.reload_layer_rgba(id, &rgba)?;
        self.layer_masks.remove(&id);
        self.layer_mask_meta.remove(&id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Soft circular dab on the user mask (creates reveal-all mask if missing).
    ///
    /// `value` is the target A8 (0 = hide, 255 = reveal). `hardness` 0..=1.
    /// `flow` 0..=1 scales the dab strength. Erase-style: use value 0 with brush.
    pub fn paint_layer_mask_dab(
        &mut self,
        id: LayerId,
        cx: f32,
        cy: f32,
        radius: f32,
        value: u8,
        hardness: f32,
        flow: f32,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "PaintLayerMaskDab: missing layer",
            ));
        }
        let need = (self.width as usize).saturating_mul(self.height as usize);
        self.ensure_mask_meta(id);
        let mask = self
            .layer_masks
            .entry(id)
            .or_insert_with(|| vec![255u8; need]);
        if mask.len() < need {
            mask.resize(need, 255);
        }
        let r = radius.max(0.5);
        let hard = hardness.clamp(0.0, 1.0);
        let fl = flow.clamp(0.0, 1.0);
        let wu = self.width as usize;
        let hu = self.height as usize;
        let x0 = ((cx - r).floor() as i32).max(0) as usize;
        let y0 = ((cy - r).floor() as i32).max(0) as usize;
        let x1 = ((cx + r).ceil() as i32).min(self.width) as usize;
        let y1 = ((cy + r).ceil() as i32).min(self.height) as usize;
        let fall_start = r * hard;
        for y in y0..y1 {
            for x in x0..x1 {
                let dx = x as f32 + 0.5 - cx;
                let dy = y as f32 + 0.5 - cy;
                let d = (dx * dx + dy * dy).sqrt();
                if d > r {
                    continue;
                }
                let cover = if d <= fall_start || r <= fall_start {
                    1.0
                } else {
                    1.0 - (d - fall_start) / (r - fall_start)
                };
                let a = (cover * fl).clamp(0.0, 1.0);
                if a <= 0.0 {
                    continue;
                }
                let i = y * wu + x;
                let cur = mask[i];
                // Blend toward target value by coverage.
                let nv = f32::from(cur) * (1.0 - a) + f32::from(value) * a;
                mask[i] = nv.round().clamp(0.0, 255.0) as u8;
            }
        }
        let _ = hu;
        // Mask dabs can affect style exteriors when mask hides effects — pad globally.
        self.mark_dirty_global_style(DocRect {
            x: x0 as i32,
            y: y0 as i32,
            width: (x1 - x0) as i32,
            height: (y1 - y0) as i32,
        });
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Export user mask for PSD channel −2. Returns `(left, top, width, height, a8)`.
    /// When `tight`, crops to non-255 default exterior... actually tight to non-default
    /// content: any value ≠ 255 when default is reveal. Simple: tight to any value ≠ 0
    /// if mask has both; else full canvas. For MVP: full canvas when present.
    pub fn export_layer_mask(
        &self,
        id: LayerId,
        tight: bool,
    ) -> PsyResult<Option<(i32, i32, i32, i32, Vec<u8>)>> {
        let Some(full) = self.layer_masks.get(&id) else {
            return Ok(None);
        };
        let w = self.width;
        let h = self.height;
        let wu = w as usize;
        let hu = h as usize;
        if full.len() < wu * hu {
            return Ok(None);
        }
        if !tight {
            return Ok(Some((0, 0, w, h, full.clone())));
        }
        // Tight AABB of values that are not fully revealed (≠ 255) OR not fully
        // hidden — use any non-255 as "mask content" so white exterior crops away.
        let mut min_x = w;
        let mut min_y = h;
        let mut max_x = 0;
        let mut max_y = 0;
        let mut any = false;
        for y in 0..hu {
            for x in 0..wu {
                if full[y * wu + x] == 255 {
                    continue;
                }
                any = true;
                min_x = min_x.min(x as i32);
                min_y = min_y.min(y as i32);
                max_x = max_x.max(x as i32 + 1);
                max_y = max_y.max(y as i32 + 1);
            }
        }
        if !any {
            // Fully white mask — emit 1×1 white
            return Ok(Some((0, 0, 1, 1, vec![255u8])));
        }
        let bw = max_x - min_x;
        let bh = max_y - min_y;
        let mut out = vec![0u8; (bw as usize) * (bh as usize)];
        for yy in 0..bh as usize {
            for xx in 0..bw as usize {
                let sx = min_x as usize + xx;
                let sy = min_y as usize + yy;
                out[yy * bw as usize + xx] = full[sy * wu + sx];
            }
        }
        Ok(Some((min_x, min_y, bw, bh, out)))
    }

    /// Whether a work path is present (**P3-14**).
    #[must_use]
    pub fn has_work_path(&self) -> bool {
        self.work_path
            .as_ref()
            .is_some_and(|p| !p.subpaths.is_empty())
    }

    /// Set work path from a document-space rectangle.
    pub fn set_work_path_rect(&mut self, x: f32, y: f32, w: f32, h: f32) -> PsyResult<()> {
        if w <= 0.0 || h <= 0.0 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetWorkPathRect: width/height must be > 0",
            ));
        }
        self.work_path = Some(PathData::from_subpath(Subpath::rect(x, y, w, h)));
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Convert current selection mask → work path (AABB contour for now).
    pub fn selection_to_work_path(&mut self) -> PsyResult<()> {
        let Some(sel) = self.selection.as_ref() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SelectionToWorkPath: no selection",
            ));
        };
        let cov = CoverageBuffer {
            width: self.width as u32,
            height: self.height as u32,
            data: sel.clone(),
        };
        let path = selection_to_path(&cov, 128);
        if path.subpaths.is_empty() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SelectionToWorkPath: empty path from selection",
            ));
        }
        self.work_path = Some(path);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Replace work path with a polyline (pen tool close) (**P3-12**).
    pub fn set_work_path_polyline(&mut self, coords: &[f32], closed: bool) -> PsyResult<()> {
        if coords.len() < 6 || !coords.len().is_multiple_of(2) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetWorkPathPolyline: need ≥3 points (flat x,y pairs)",
            ));
        }
        let mut pts: Vec<[f32; 2]> = Vec::with_capacity(coords.len() / 2);
        for i in (0..coords.len()).step_by(2) {
            pts.push([coords[i], coords[i + 1]]);
        }
        self.work_path = Some(polyline_to_path(&pts, closed));
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Boolean current work path with another polyline (**P3-11**).
    pub fn work_path_boolean(
        &mut self,
        other_coords: &[f32],
        other_closed: bool,
        op: &str,
    ) -> PsyResult<()> {
        let Some(a) = self.work_path.clone() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "WorkPathBoolean: no work path",
            ));
        };
        if other_coords.len() < 6 || !other_coords.len().is_multiple_of(2) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "WorkPathBoolean: other path needs ≥3 points",
            ));
        }
        let mut pts = Vec::with_capacity(other_coords.len() / 2);
        for chunk in other_coords.chunks_exact(2) {
            pts.push([chunk[0], chunk[1]]);
        }
        let b = polyline_to_path(&pts, other_closed);
        let op = match op.trim().to_ascii_lowercase().as_str() {
            "combine" | "union" | "add" => crate::vector::PathBooleanOp::Combine,
            "subtract" | "sub" | "difference" => crate::vector::PathBooleanOp::Subtract,
            "intersect" | "and" => crate::vector::PathBooleanOp::Intersect,
            "exclude" | "xor" => crate::vector::PathBooleanOp::Exclude,
            other => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("WorkPathBoolean: unknown op {other}"),
                ));
            }
        };
        self.work_path = Some(crate::vector::path_boolean(&a, &b, op));
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Tight AABB of non-zero alpha on a layer (document space).
    pub fn layer_content_bounds(&mut self, id: LayerId) -> PsyResult<Option<DocRect>> {
        if !self.stores.contains_key(&id) {
            return Ok(None);
        }
        let w = self.width;
        let h = self.height;
        if w < 1 || h < 1 {
            return Ok(None);
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: w,
            height: h,
        };
        let src = {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "layer store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "bounds flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        let wu = w as usize;
        let hu = h as usize;
        let mut min_x = w;
        let mut min_y = h;
        let mut max_x = 0;
        let mut max_y = 0;
        let mut any = false;
        for y in 0..hu {
            for x in 0..wu {
                let a = src[(y * wu + x) * 4 + 3];
                if a == 0 {
                    continue;
                }
                any = true;
                min_x = min_x.min(x as i32);
                min_y = min_y.min(y as i32);
                max_x = max_x.max(x as i32 + 1);
                max_y = max_y.max(y as i32 + 1);
            }
        }
        if !any {
            return Ok(None);
        }
        Ok(Some(DocRect {
            x: min_x,
            y: min_y,
            width: (max_x - min_x).max(1),
            height: (max_y - min_y).max(1),
        }))
    }

    /// Resample layer pixels into dest box with optional rotation around centre.
    ///
    /// `dx,dy,dw,dh` describe the unrotated axis-aligned content box.
    /// `rotation_deg` is clockwise degrees around the box centre.
    pub fn transform_layer_to_rect(
        &mut self,
        id: LayerId,
        dx: i32,
        dy: i32,
        dw: i32,
        dh: i32,
    ) -> PsyResult<DocRect> {
        self.transform_layer_affine(id, dx, dy, dw, dh, 0.0)
    }

    /// Free Transform commit with rotation (**P2-27**).
    pub fn transform_layer_affine(
        &mut self,
        id: LayerId,
        dx: i32,
        dy: i32,
        dw: i32,
        dh: i32,
        rotation_deg: f32,
    ) -> PsyResult<DocRect> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TransformPaintLayer: missing layer",
            ));
        }
        if dw < 1 || dh < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TransformPaintLayer: width/height must be ≥ 1",
            ));
        }
        let w = self.width;
        let h = self.height;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: w,
            height: h,
        };
        let n = (w as usize)
            .checked_mul(h as usize)
            .and_then(|p| p.checked_mul(4))
            .ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "TransformPaintLayer: overflow",
                )
            })?;
        let src = {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "layer store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "transform flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        // Content bounds of source (tight AABB of non-zero alpha).
        let mut min_x = w;
        let mut min_y = h;
        let mut max_x = 0;
        let mut max_y = 0;
        let wu = w as usize;
        let hu = h as usize;
        let mut any = false;
        for y in 0..hu {
            for x in 0..wu {
                let a = src[(y * wu + x) * 4 + 3];
                if a == 0 {
                    continue;
                }
                any = true;
                min_x = min_x.min(x as i32);
                min_y = min_y.min(y as i32);
                max_x = max_x.max(x as i32 + 1);
                max_y = max_y.max(y as i32 + 1);
            }
        }
        let mut dst = vec![0u8; n];
        if any {
            let sw = (max_x - min_x).max(1) as f32;
            let sh = (max_y - min_y).max(1) as f32;
            let cx = dx as f32 + dw as f32 * 0.5;
            let cy = dy as f32 + dh as f32 * 0.5;
            // Inverse rotation (map canvas → unrotated local).
            let rad = (-rotation_deg).to_radians();
            let cos = rad.cos();
            let sin = rad.sin();
            let half_w = dw as f32 * 0.5;
            let half_h = dh as f32 * 0.5;
            // Scan expanded AABB of rotated rect to catch all dest pixels.
            let ext = ((half_w * half_w + half_h * half_h).sqrt().ceil() as i32) + 2;
            let x0 = (cx as i32 - ext).max(0);
            let y0 = (cy as i32 - ext).max(0);
            let x1 = (cx as i32 + ext).min(w);
            let y1 = (cy as i32 + ext).min(h);
            for py in y0..y1 {
                for px in x0..x1 {
                    let dxp = px as f32 + 0.5 - cx;
                    let dyp = py as f32 + 0.5 - cy;
                    let lx = dxp * cos - dyp * sin;
                    let ly = dxp * sin + dyp * cos;
                    if lx < -half_w || lx >= half_w || ly < -half_h || ly >= half_h {
                        continue;
                    }
                    let u = (lx + half_w) / dw as f32;
                    let v = (ly + half_h) / dh as f32;
                    let sx = min_x as f32 + u * (sw - 1.0).max(0.0);
                    let sy = min_y as f32 + v * (sh - 1.0).max(0.0);
                    let di = (py as usize * wu + px as usize) * 4;
                    if di + 3 >= dst.len() {
                        continue;
                    }
                    let sample = sample_rgba_bilinear(&src, wu, hu, sx, sy);
                    dst[di..di + 4].copy_from_slice(&sample);
                }
            }
        }
        self.stores.remove(&id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, w, h, &dst)?;
        let dirty = DocRect {
            x: 0,
            y: 0,
            width: w,
            height: h,
        };
        self.last_dirty = Some(dirty);
        Ok(dirty)
    }

    /// Rasterize work path into the selection mask.
    pub fn work_path_to_selection(&mut self, soft: f32) -> PsyResult<()> {
        let Some(path) = self.work_path.as_ref() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "WorkPathToSelection: no work path",
            ));
        };
        let mask = path_to_selection(
            path,
            self.width as u32,
            self.height as u32,
            soft.max(0.0),
        );
        self.selection = Some(mask.data);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Rasterize work path directly onto a layer user mask and retain the path
    /// as the vector-mask source (**P3-14** — no intermediate selection required).
    pub fn work_path_to_layer_mask(&mut self, id: LayerId, soft: f32) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "WorkPathToLayerMask: missing layer",
            ));
        }
        let Some(path) = self.work_path.clone() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "WorkPathToLayerMask: no work path",
            ));
        };
        let mask = path_to_selection(
            &path,
            self.width as u32,
            self.height as u32,
            soft.max(0.0),
        );
        self.layer_masks.insert(id, mask.data);
        self.layer_mask_meta.entry(id).or_default();
        self.layer_vector_paths.insert(id, path);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Whether the layer has a retained vector-mask path (**P3-14**).
    #[must_use]
    pub fn has_vector_mask_path(&self, id: LayerId) -> bool {
        self.layer_vector_paths.contains_key(&id)
    }

    /// Flatten retained vector-mask path to polyline coords for PSD `vmsk` write.
    #[must_use]
    pub fn layer_vector_path_coords(&self, id: LayerId) -> Option<Vec<f32>> {
        let path = self.layer_vector_paths.get(&id)?;
        let polys = crate::vector::flatten_path(path, 0.75);
        let poly = polys.first()?;
        if poly.len() < 3 {
            return None;
        }
        let mut coords = Vec::with_capacity(poly.len() * 2);
        for p in poly {
            coords.push(p[0]);
            coords.push(p[1]);
        }
        Some(coords)
    }

    /// Re-rasterize a retained vector mask path into the user mask A8.
    pub fn reraasterize_vector_mask(&mut self, id: LayerId, soft: f32) -> PsyResult<()> {
        let Some(path) = self.layer_vector_paths.get(&id).cloned() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "RerasterizeVectorMask: no vector path",
            ));
        };
        let mask = path_to_selection(
            &path,
            self.width as u32,
            self.height as u32,
            soft.max(0.0),
        );
        self.layer_masks.insert(id, mask.data);
        self.layer_mask_meta.entry(id).or_default();
        self.revision = self.revision.saturating_add(1);
        Ok(())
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

    /// Max write-expand across all layer styles (**P3-02** / `05` §8.4).
    #[must_use]
    pub fn max_style_write_expand(&self) -> i32 {
        self.styles
            .values()
            .map(crate::style::write_expand_px)
            .max()
            .unwrap_or(0)
    }

    /// Write-expand for one layer's style (0 if none).
    #[must_use]
    pub fn style_write_expand_for(&self, id: LayerId) -> i32 {
        self.styles
            .get(&id)
            .map(crate::style::write_expand_px)
            .unwrap_or(0)
    }

    /// Expand `r` by the layer's style footprint + 1px AA, clamp to canvas, union into `last_dirty`.
    fn mark_dirty_with_style(&mut self, r: DocRect, layer: LayerId) {
        let exp = self
            .styles
            .get(&layer)
            .map(crate::style::layer_style_expand)
            .unwrap_or_default();
        let mut e = crate::composite::expand_rect_effect(r, exp);
        // 1px fringe for bilinear / antialias on exterior edges.
        e = crate::composite::expand_rect(e, 1);
        e = crate::composite::clamp_rect_to_canvas(e, self.width, self.height);
        self.last_dirty = Some(match self.last_dirty {
            None => e,
            Some(u) => crate::composite::union_rect(u, e),
        });
    }

    /// Expand `r` by max style write-expand (when layer unknown / multi-layer ops).
    fn mark_dirty_global_style(&mut self, r: DocRect) {
        let pad = self.max_style_write_expand().max(1);
        let e = crate::composite::clamp_rect_to_canvas(
            crate::composite::expand_rect(r, pad),
            self.width,
            self.height,
        );
        self.last_dirty = Some(match self.last_dirty {
            None => e,
            Some(u) => crate::composite::union_rect(u, e),
        });
    }

    /// Bottom-first layer order for flatten / export.
    #[must_use]
    pub fn layer_order(&self) -> &[LayerId] {
        &self.order
    }

    /// True when the layer has a tile store in this workspace (cheap existence probe
    /// used by the wasm shell to skip no-op undo snapshots on idempotent ensures).
    #[must_use]
    pub fn has_layer(&self, id: LayerId) -> bool {
        self.stores.contains_key(&id)
    }

    /// Reorder one layer within the paint stack (`toward_top` = higher z).
    pub fn reorder_layer(&mut self, id: LayerId, toward_top: bool) -> PsyResult<()> {
        let i = self.order.iter().position(|x| *x == id).ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "reorder_layer: layer not in paint order",
            )
        })?;
        let j = if toward_top { i + 1 } else { i.wrapping_sub(1) };
        if j >= self.order.len() {
            return Ok(()); // already at edge
        }
        self.order.swap(i, j);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Mutable access to a layer store (export / dab paths).
    pub fn store_mut(&mut self, id: LayerId) -> Option<&mut TileStore> {
        self.stores.get_mut(&id)
    }

    /// Set or clear the display LUT applied at flatten time (P2-09).
    pub fn set_display_lut(&mut self, lut: Option<RgbLut>) {
        self.invert_active = lut.is_some();
        self.display_lut = lut;
        self.revision = self.revision.saturating_add(1);
    }

    /// P3-19: named display LUT (`none` | `invert` | `posterize` | `threshold`).
    pub fn set_display_lut_kind(&mut self, kind: &str, param: u8) -> PsyResult<()> {
        let kind = kind.trim().to_ascii_lowercase();
        match kind.as_str() {
            "none" | "" => {
                self.display_lut = None;
                self.invert_active = false;
            }
            "invert" => {
                self.display_lut = Some(build_lut(&AdjustmentParams::Invert));
                self.invert_active = true;
            }
            "posterize" => {
                let levels = param.max(2);
                self.display_lut = Some(build_lut(&AdjustmentParams::Posterize { levels }));
                self.invert_active = false;
            }
            "threshold" => {
                self.display_lut = Some(build_lut(&AdjustmentParams::Threshold { level: param }));
                self.invert_active = false;
            }
            other => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("unknown display LUT kind: {other}"),
                ));
            }
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    #[must_use]
    pub fn invert_active(&self) -> bool {
        self.invert_active
    }

    /// Attach or clear a layer style preset for flatten (**P3-07**).
    ///
    /// Optional `distance` / `size` / `opacity` / colour override defaults.
    pub fn set_layer_style_preset(
        &mut self,
        id: LayerId,
        effect: &str,
        enabled: bool,
    ) -> PsyResult<()> {
        self.set_layer_style_preset_params(
            id,
            effect,
            enabled,
            None,
            None,
            None,
            None,
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
    }

    /// Style preset with optional param overrides
    /// (distance/size/opacity/colour/pattern/spread/choke/noise/angle).
    ///
    /// When `merge` is true, new effect fields are **added** to any existing style
    /// (multi-effect stack). When false, the style is replaced (default).
    #[allow(clippy::too_many_arguments)]
    pub fn set_layer_style_preset_params(
        &mut self,
        id: LayerId,
        effect: &str,
        enabled: bool,
        distance: Option<f32>,
        size: Option<f32>,
        opacity: Option<u8>,
        color: Option<[u8; 3]>,
        merge: bool,
        pattern_id: Option<&str>,
        spread: Option<f32>,
        choke: Option<f32>,
        noise: Option<f32>,
        angle_deg: Option<f32>,
        use_global_light: Option<bool>,
    ) -> PsyResult<()> {
        let effect = effect.trim().to_ascii_lowercase();
        if !enabled || effect == "none" || effect.is_empty() {
            self.styles.remove(&id);
            self.revision = self.revision.saturating_add(1);
            return Ok(());
        }
        let mut style = if merge {
            self.styles.get(&id).cloned().unwrap_or_default()
        } else {
            LayerStyle::default()
        };
        style.enabled = true;
        match effect.as_str() {
            "dropshadow" | "drop_shadow" | "drop-shadow" => {
                let mut p = DropShadowParams::default();
                if let Some(d) = distance {
                    p.distance = d.max(0.0);
                }
                if let Some(s) = size {
                    p.size = s.max(0.0);
                }
                if let Some(o) = opacity {
                    p.common.opacity = o;
                }
                if let Some(c) = color {
                    p.color = c;
                }
                if let Some(sp) = spread {
                    p.spread = sp.clamp(0.0, 100.0);
                }
                if let Some(n) = noise {
                    p.noise = n.clamp(0.0, 100.0);
                }
                if let Some(a) = angle_deg {
                    p.angle_deg = a.rem_euclid(360.0);
                }
                if let Some(ugl) = use_global_light {
                    p.use_global_light = ugl;
                }
                if merge {
                    style.drop_shadow.push(p);
                } else {
                    style.drop_shadow = vec![p];
                }
            }
            "innershadow" | "inner_shadow" | "inner-shadow" => {
                let mut p = crate::style::shadow::InnerShadowParams::default();
                if let Some(d) = distance {
                    p.distance = d.max(0.0);
                }
                if let Some(s) = size {
                    p.size = s.max(0.0);
                }
                if let Some(o) = opacity {
                    p.common.opacity = o;
                }
                if let Some(c) = color {
                    p.color = c;
                }
                if let Some(ch) = choke {
                    p.choke = ch.clamp(0.0, 100.0);
                }
                if let Some(n) = noise {
                    p.noise = n.clamp(0.0, 100.0);
                }
                if let Some(a) = angle_deg {
                    p.angle_deg = a.rem_euclid(360.0);
                }
                if let Some(ugl) = use_global_light {
                    p.use_global_light = ugl;
                }
                if merge {
                    style.inner_shadow.push(p);
                } else {
                    style.inner_shadow = vec![p];
                }
            }
            "outerglow" | "outer_glow" | "outer-glow" => {
                let mut g = OuterGlowParams::default();
                if let Some(s) = size {
                    g.base.size = s.max(0.0);
                }
                if let Some(o) = opacity {
                    g.base.common.opacity = o;
                }
                if let Some(c) = color {
                    g.base.color = c;
                }
                if let Some(sp) = spread {
                    g.spread = sp.clamp(0.0, 100.0);
                }
                if let Some(n) = noise {
                    g.base.noise = n.clamp(0.0, 100.0);
                }
                style.outer_glow = Some(g);
            }
            "innerglow" | "inner_glow" | "inner-glow" => {
                let mut g = crate::style::glow::InnerGlowParams::default();
                if let Some(s) = size {
                    g.base.size = s.max(0.0);
                }
                if let Some(o) = opacity {
                    g.base.common.opacity = o;
                }
                if let Some(c) = color {
                    g.base.color = c;
                }
                if let Some(ch) = choke {
                    g.choke = ch.clamp(0.0, 100.0);
                }
                if let Some(n) = noise {
                    g.base.noise = n.clamp(0.0, 100.0);
                }
                style.inner_glow = Some(g);
            }
            "stroke" => {
                let mut p = StrokeParams::default();
                if let Some(s) = size {
                    p.size = s.max(0.0);
                }
                if let Some(o) = opacity {
                    p.common.opacity = o;
                }
                if let Some(c) = color {
                    p.fill = crate::style::stroke::StrokeFill::Color { color: c };
                }
                if merge {
                    style.stroke.push(p);
                } else {
                    style.stroke = vec![p];
                }
            }
            "coloroverlay" | "color_overlay" | "color-overlay" => {
                let co = ColorOverlayParams {
                    color: color.unwrap_or([80, 140, 255]),
                    common: crate::style::engine::EffectCommon {
                        opacity: opacity.unwrap_or(128),
                        ..Default::default()
                    },
                };
                if merge {
                    style.color_overlay.push(co);
                } else {
                    style.color_overlay = vec![co];
                }
            }
            "gradientoverlay" | "gradient_overlay" | "gradient-overlay" => {
                let mut g = crate::style::overlay::GradientOverlayParams::default();
                if let Some(o) = opacity {
                    g.common.opacity = o;
                }
                if let Some(d) = distance {
                    // Distance slider → gradient angle (degrees).
                    g.angle_deg = d.rem_euclid(360.0);
                }
                if let Some(s) = size {
                    // Size slider → scale percent (10..150 PSD-ish).
                    g.scale = s.clamp(10.0, 150.0);
                }
                if merge {
                    style.gradient_overlay.push(g);
                } else {
                    style.gradient_overlay = vec![g];
                }
            }
            "satin" => {
                let mut s = crate::style::overlay::SatinParams::default();
                if let Some(d) = distance {
                    s.distance = d.max(0.0);
                }
                if let Some(sz) = size {
                    s.size = sz.max(0.0);
                }
                if let Some(o) = opacity {
                    s.common.opacity = o;
                }
                if let Some(c) = color {
                    s.color = c;
                }
                style.satin = Some(s);
            }
            // P3-08 approximate: Smooth technique only; params preserved for round-trip.
            "bevel" | "bevelemboss" | "bevel_emboss" | "bevel-emboss" | "emboss" => {
                let mut b = crate::style::bevel::BevelEmbossParams {
                    // Always Smooth (MVP-0); Chisel not implemented.
                    technique: crate::style::bevel::BevelTechnique::Smooth,
                    style: crate::style::bevel::BevelStyle::InnerBevel,
                    ..Default::default()
                };
                if let Some(s) = size {
                    b.size = s.max(0.0);
                }
                if let Some(d) = distance {
                    // Re-use distance as depth percent when provided.
                    b.depth = d.clamp(1.0, 1000.0);
                }
                if let Some(o) = opacity {
                    b.common.opacity = o;
                    b.highlight_opacity = o;
                    b.shadow_opacity = o;
                }
                if let Some(c) = color {
                    b.shadow_color = c;
                }
                style.bevel_emboss = Some(b);
            }
            "patternoverlay" | "pattern_overlay" | "pattern-overlay" | "pattern" => {
                let mut p = crate::style::overlay::PatternOverlayParams::default();
                if let Some(o) = opacity {
                    p.common.opacity = o;
                }
                if let Some(s) = size {
                    // size → scale percent (Layer Style dialog Size slider)
                    p.scale = s.clamp(1.0, 1000.0);
                }
                if let Some(d) = distance {
                    // distance → angle degrees (reuse Distance slider for pattern angle)
                    p.angle_deg = d.rem_euclid(360.0);
                }
                // Prefer explicit id from UI; else last defined paint-host pattern (**P3-30**).
                if let Some(pid) = pattern_id.filter(|s| !s.is_empty()) {
                    p.pattern_id = pid.to_string();
                    p.pattern_name = self
                        .patterns
                        .get(pid)
                        .map(|d| d.id.name.clone())
                        .unwrap_or_else(|| pid.to_string());
                } else if let Some(last) = self.patterns.patterns.last() {
                    p.pattern_id = last.id.id.clone();
                    p.pattern_name = last.id.name.clone();
                } else {
                    p.pattern_name = "Defined Pattern".into();
                    p.pattern_id = "psy.pattern.default".into();
                }
                style.pattern_overlay = Some(p);
            }
            other => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("unknown paint layer style effect: {other}"),
                ));
            }
        }
        // P3-02: exterior effects expand dirty coverage for incremental present.
        let exp = crate::style::expand::layer_style_expand(&style).write_radius();
        self.styles.insert(id, style);
        self.last_dirty = Some(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        });
        // Keep expand on the field for future ROI paths (full canvas for style apply).
        let _ = exp;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Drop all layers and open stroke; keep or change canvas size.
    pub fn reset(&mut self, width: i32, height: i32) -> PsyResult<()> {
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "PaintWorkspace reset dimensions must be ≥ 1",
            ));
        }
        self.width = width;
        self.height = height;
        self.stores.clear();
        self.order.clear();
        self.visible.clear();
        self.opacity.clear();
        self.fill_opacity.clear();
        self.blend.clear();
        self.clipping.clear();
        self.styles.clear();
        self.open = None;
        self.last_dirty = None;
        self.display_lut = None;
        self.invert_active = false;
        self.selection = None;
        self.work_path = None;
        self.so_sources.clear();
        self.so_filter_masks.clear();
        self.so_placements.clear();
        self.layer_masks.clear();
        self.layer_mask_meta.clear();
        self.layer_vector_paths.clear();
        self.patterns = crate::document::PatternStore::new();
        self.extra_channels.clear();
        self.fade_base = None;
        self.global_light = GlobalLight::default();
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Write straight RGBA8 into a layer at document origin `(ox, oy)`.
    ///
    /// `rgba` must be `width * height * 4` bytes. Only tiles that intersect the
    /// source rect are materialised (sparsity preserved outside).
    ///
    /// When `source_over` is true, transparent source pixels are skipped and
    /// partial alpha is blended (type stamps, path strokes). When false, every
    /// source pixel replaces destination (open/decode).
    pub fn load_layer_rgba(
        &mut self,
        id: LayerId,
        ox: i32,
        oy: i32,
        width: i32,
        height: i32,
        rgba: &[u8],
    ) -> PsyResult<DocRect> {
        self.load_layer_rgba_ex(id, ox, oy, width, height, rgba, false)
    }

    /// Load with optional source-over composite (**P3-17 / P3-12** stamps).
    pub fn load_layer_rgba_ex(
        &mut self,
        id: LayerId,
        ox: i32,
        oy: i32,
        width: i32,
        height: i32,
        rgba: &[u8],
        source_over: bool,
    ) -> PsyResult<DocRect> {
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "LoadLayerPixels: width/height must be ≥ 1",
            ));
        }
        let expected = (width as usize)
            .checked_mul(height as usize)
            .and_then(|n| n.checked_mul(4))
            .ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "LoadLayerPixels: dimensions overflow",
                )
            })?;
        if rgba.len() != expected {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "LoadLayerPixels: rgba length must equal width*height*4",
            )
            .with_context("expected", expected.to_string())
            .with_context("got", rgba.len().to_string()));
        }
        // Hard ceiling: 64 MiB per command (~16M px) — larger files must tile-chunk.
        if expected > 64 * 1024 * 1024 {
            return Err(PsyError::new(
                PsyErrorCode::BudgetExceeded,
                "LoadLayerPixels: region exceeds 64 MiB; chunk the upload",
            ));
        }
        self.ensure_layer(id, false)?;
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "layer store missing after ensure")
        })?;
        let depth = store.depth();
        let ts = i32::from(self.tile_size);
        let x0 = ox;
        let y0 = oy;
        let x1 = ox + width;
        let y1 = oy + height;
        let col0 = x0.div_euclid(ts);
        let row0 = y0.div_euclid(ts);
        let col1 = (x1 - 1).div_euclid(ts);
        let row1 = (y1 - 1).div_euclid(ts);

        for row in row0..=row1 {
            for col in col0..=col1 {
                let coord = TileCoord {
                    col,
                    row,
                    level: 0,
                };
                let buf = store.write(coord)?;
                let origin_x = col * ts;
                let origin_y = row * ts;
                for ly in 0..ts {
                    let dy = origin_y + ly;
                    if dy < y0 || dy >= y1 {
                        continue;
                    }
                    for lx in 0..ts {
                        let dx = origin_x + lx;
                        if dx < x0 || dx >= x1 {
                            continue;
                        }
                        let sx = (dx - x0) as usize;
                        let sy = (dy - y0) as usize;
                        let si = (sy * width as usize + sx) * 4;
                        if si + 3 >= rgba.len() {
                            continue;
                        }
                        let px = (ly * ts + lx) as usize;
                        let src_px = [rgba[si], rgba[si + 1], rgba[si + 2], rgba[si + 3]];
                        if source_over {
                            let sa = src_px[3];
                            if sa == 0 {
                                continue;
                            }
                            let dst_px = read_rgba_u8(buf, px, depth);
                            if sa == 255 {
                                write_rgba_u8(buf, px, depth, src_px);
                                continue;
                            }
                            let sa_f = f32::from(sa) / 255.0;
                            let da_f = f32::from(dst_px[3]) / 255.0;
                            let out_a = sa_f + da_f * (1.0 - sa_f);
                            if out_a < 1e-6 {
                                write_rgba_u8(buf, px, depth, [0, 0, 0, 0]);
                                continue;
                            }
                            let mut out = [0u8; 4];
                            for c in 0..3 {
                                let sc = f32::from(src_px[c]);
                                let dc = f32::from(dst_px[c]);
                                let out_c =
                                    (sc * sa_f + dc * da_f * (1.0 - sa_f)) / out_a;
                                out[c] = out_c.round().clamp(0.0, 255.0) as u8;
                            }
                            out[3] = (out_a * 255.0).round().clamp(0.0, 255.0) as u8;
                            write_rgba_u8(buf, px, depth, out);
                        } else {
                            write_rgba_u8(buf, px, depth, src_px);
                        }
                    }
                }
            }
        }

        let dirty = DocRect {
            x: x0,
            y: y0,
            width,
            height,
        };
        // P3-02: exterior styles expand the present dirty beyond ink.
        self.mark_dirty_with_style(dirty, id);
        self.revision = self.revision.saturating_add(1);
        Ok(dirty)
    }

    /// Drop one layer store. No-op if missing.
    pub fn remove_layer(&mut self, id: LayerId) {
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.visible.remove(&id);
        self.opacity.remove(&id);
        self.fill_opacity.remove(&id);
        self.blend.remove(&id);
        self.clipping.remove(&id);
        self.styles.remove(&id);
        self.names.remove(&id);
        self.so_sources.remove(&id);
        self.so_filter_masks.remove(&id);
        self.so_placements.remove(&id);
        self.layer_masks.remove(&id);
        self.layer_mask_meta.remove(&id);
        self.revision = self.revision.saturating_add(1);
    }

    /// Snapshot live layer tiles as smart-object source (**P3-09**).
    pub fn snapshot_smart_source(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SnapshotSmartSource: layer store missing",
            ));
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "snapshot store missing")
        })?;
        let buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "snapshot flatten failed")
                .with_context("detail", e.to_string())
        })?;
        self.so_sources.insert(id, buf);
        // Seed placement from tight content bounds (or full canvas).
        if let Ok(Some(b)) = self.layer_content_bounds(id) {
            self.so_placements.insert(
                id,
                SmartPlacement {
                    x: b.x,
                    y: b.y,
                    width: b.width.max(1),
                    height: b.height.max(1),
                    rotation_deg: 0.0,
                },
            );
        } else {
            self.so_placements.insert(
                id,
                SmartPlacement {
                    x: 0,
                    y: 0,
                    width: self.width.max(1),
                    height: self.height.max(1),
                    rotation_deg: 0.0,
                },
            );
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Whether a smart-object source body is retained for this layer.
    #[must_use]
    pub fn has_smart_source(&self, id: LayerId) -> bool {
        self.so_sources.contains_key(&id)
    }

    /// Drop smart-object source (Rasterize / discard non-destructive body).
    pub fn clear_smart_source(&mut self, id: LayerId) {
        self.so_sources.remove(&id);
        self.so_filter_masks.remove(&id);
        self.so_placements.remove(&id);
        self.revision = self.revision.saturating_add(1);
    }

    /// Set SO placement (does not re-render; call reeval or apply_smart_placement).
    pub fn set_smart_placement(
        &mut self,
        id: LayerId,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        rotation_deg: f32,
    ) -> PsyResult<()> {
        if !self.so_sources.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSmartPlacement: no SO source",
            ));
        }
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSmartPlacement: empty box",
            ));
        }
        self.so_placements.insert(
            id,
            SmartPlacement {
                x,
                y,
                width,
                height,
                rotation_deg,
            },
        );
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    #[must_use]
    pub fn smart_placement(&self, id: LayerId) -> Option<SmartPlacement> {
        self.so_placements.get(&id).copied()
    }

    /// Translate SO placement by (dx, dy) and re-render from source.
    pub fn translate_smart_placement(
        &mut self,
        id: LayerId,
        dx: i32,
        dy: i32,
        filters: &[(String, f32)],
    ) -> PsyResult<()> {
        let mut p = self.so_placements.get(&id).copied().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TranslateSmartPlacement: no placement",
            )
        })?;
        p.x += dx;
        p.y += dy;
        self.so_placements.insert(id, p);
        self.reeval_smart_filters(id, filters)
    }

    /// Apply placement transform to live tiles (source buffer unchanged).
    pub fn apply_smart_placement(&mut self, id: LayerId) -> PsyResult<()> {
        let Some(p) = self.so_placements.get(&id).copied() else {
            return Ok(());
        };
        // transform_layer_affine maps current content AABB → dest box + rotation.
        self.transform_layer_affine(id, p.x, p.y, p.width, p.height, p.rotation_deg)?;
        Ok(())
    }

    /// Capture the current selection as the **shared** smart-filter mask (**P3-10**).
    pub fn set_smart_filter_mask_from_selection(&mut self, id: LayerId) -> PsyResult<()> {
        if !self.so_sources.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSmartFilterMask: layer has no SO source (convert first)",
            ));
        }
        let Some(sel) = self.selection.as_ref() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSmartFilterMask: empty selection",
            ));
        };
        let expected = (self.width as usize).saturating_mul(self.height as usize);
        if sel.len() < expected {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSmartFilterMask: selection size mismatch",
            ));
        }
        self.so_filter_masks
            .insert(id, sel[..expected].to_vec());
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Clear the shared smart-filter mask for a layer.
    pub fn clear_smart_filter_mask(&mut self, id: LayerId) {
        self.so_filter_masks.remove(&id);
        self.revision = self.revision.saturating_add(1);
    }

    #[must_use]
    pub fn has_smart_filter_mask(&self, id: LayerId) -> bool {
        self.so_filter_masks.contains_key(&id)
    }

    /// Reload live tiles from the retained smart-object source.
    pub fn restore_smart_source(&mut self, id: LayerId) -> PsyResult<()> {
        let buf = self
            .so_sources
            .get(&id)
            .cloned()
            .ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "RestoreSmartSource: no source body",
                )
            })?;
        let expected = (self.width as usize)
            .saturating_mul(self.height as usize)
            .saturating_mul(4);
        if buf.len() != expected {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "RestoreSmartSource: source size mismatch (resize workspace first)",
            ));
        }
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &buf)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        self.last_dirty = Some(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        });
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Re-evaluate smart filters: restore source, apply each filter, then blend
    /// with the shared mask (filtered where mask is high, source where low).
    pub fn reeval_smart_filters(
        &mut self,
        id: LayerId,
        filters: &[(String, f32)],
    ) -> PsyResult<()> {
        let source = self
            .so_sources
            .get(&id)
            .cloned()
            .ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "ReevalSmartFilters: no source body",
                )
            })?;
        self.restore_smart_source(id)?;
        for (name, param) in filters {
            if name.is_empty() {
                continue;
            }
            self.apply_filter(id, name, *param)?;
        }
        // Apply shared smart-filter mask: lerp(filtered, source, mask).
        if let Some(mask) = self.so_filter_masks.get(&id).cloned() {
            let roi = DocRect {
                x: 0,
                y: 0,
                width: self.width,
                height: self.height,
            };
            let filtered = {
                let store = self.stores.get_mut(&id).ok_or_else(|| {
                    PsyError::new(PsyErrorCode::Internal, "reeval mask: store")
                })?;
                flatten_store_roi(store, roi).map_err(|e| {
                    PsyError::new(PsyErrorCode::Internal, "reeval mask flatten")
                        .with_context("detail", e.to_string())
                })?
            };
            let n = source.len().min(filtered.len());
            let mut out = filtered;
            let px = n / 4;
            for i in 0..px {
                let t = f32::from(mask.get(i).copied().unwrap_or(255)) / 255.0;
                let o = i * 4;
                for c in 0..4 {
                    let f = f32::from(out[o + c]);
                    let s = f32::from(source[o + c]);
                    out[o + c] = (f * t + s * (1.0 - t)).round().clamp(0.0, 255.0) as u8;
                }
            }
            let op = self.layer_opacity(id);
            let bl = self.layer_blend(id);
            let vis = self.layer_visible(id);
            self.stores.remove(&id);
            self.order.retain(|x| *x != id);
            self.ensure_layer(id, false)?;
            self.load_layer_rgba(id, 0, 0, self.width, self.height, &out)?;
            self.set_layer_blend_params(id, Some(op), Some(bl));
            self.set_layer_visible(id, vis);
        }
        // Placement last: source body stays untransformed (**P3-09**).
        self.apply_smart_placement(id)?;
        Ok(())
    }

    /// Translate layer pixels by `(dx, dy)` (document space). Clips to canvas.
    ///
    /// Used by the Move tool (**P1-25**). Empty destination remains transparent.
    pub fn translate_layer(&mut self, id: LayerId, dx: i32, dy: i32) -> PsyResult<DocRect> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TranslatePaintLayer: missing layer",
            ));
        }
        let w = self.width;
        let h = self.height;
        if w < 1 || h < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "TranslatePaintLayer: empty canvas",
            ));
        }
        if dx == 0 && dy == 0 {
            return Ok(DocRect {
                x: 0,
                y: 0,
                width: 0,
                height: 0,
            });
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: w,
            height: h,
        };
        let n = (w as usize)
            .checked_mul(h as usize)
            .and_then(|p| p.checked_mul(4))
            .ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "TranslatePaintLayer: dimensions overflow",
                )
            })?;
        let src = {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "layer store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "translate flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        let mut dst = vec![0u8; n];
        let wu = w as usize;
        let hu = h as usize;
        for y in 0..hu {
            for x in 0..wu {
                let si = (y * wu + x) * 4;
                if si + 3 >= src.len() || src[si + 3] == 0 {
                    continue;
                }
                let nx = x as i32 + dx;
                let ny = y as i32 + dy;
                if nx < 0 || ny < 0 || nx >= w || ny >= h {
                    continue;
                }
                let di = (ny as usize * wu + nx as usize) * 4;
                if di + 3 < dst.len() {
                    dst[di..di + 4].copy_from_slice(&src[si..si + 4]);
                }
            }
        }
        // Replace store; keep order / visibility / styles.
        self.stores.remove(&id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, w, h, &dst)?;
        let dirty = DocRect {
            x: 0,
            y: 0,
            width: w,
            height: h,
        };
        self.last_dirty = Some(dirty);
        Ok(dirty)
    }

    /// Toggle flatten visibility for a layer (mirrors DocTree `SetLayerVisible`).
    pub fn set_layer_visible(&mut self, id: LayerId, visible: bool) {
        // Always record — eye toggles must win even if the store was keyed earlier.
        self.visible.insert(id, visible);
        self.revision = self.revision.saturating_add(1);
    }

    #[must_use]
    pub fn layer_visible(&self, id: LayerId) -> bool {
        self.visible.get(&id).copied().unwrap_or(true)
    }

    /// Set opacity + fill opacity + blend for flatten (PSD open / SetLayerBlend).
    pub fn set_layer_blend_params(
        &mut self,
        id: LayerId,
        opacity: Option<u8>,
        blend_mode: Option<BlendMode>,
    ) {
        self.set_layer_blend_params_full(id, opacity, None, blend_mode);
    }

    /// Full blend params including fill opacity (`05` §3 / §12.2).
    pub fn set_layer_blend_params_full(
        &mut self,
        id: LayerId,
        opacity: Option<u8>,
        fill_opacity: Option<u8>,
        blend_mode: Option<BlendMode>,
    ) {
        if let Some(o) = opacity {
            self.opacity.insert(id, o);
        }
        if let Some(f) = fill_opacity {
            self.fill_opacity.insert(id, f);
        }
        if let Some(m) = blend_mode {
            self.blend.insert(id, m);
        }
        if opacity.is_some() || fill_opacity.is_some() || blend_mode.is_some() {
            self.revision = self.revision.saturating_add(1);
        }
    }

    pub fn set_layer_clipping(&mut self, id: LayerId, clipping: bool) {
        self.clipping.insert(id, clipping);
        self.revision = self.revision.saturating_add(1);
    }

    #[must_use]
    pub fn layer_opacity(&self, id: LayerId) -> u8 {
        self.opacity.get(&id).copied().unwrap_or(255)
    }

    #[must_use]
    pub fn layer_fill_opacity(&self, id: LayerId) -> u8 {
        self.fill_opacity.get(&id).copied().unwrap_or(255)
    }

    #[must_use]
    pub fn layer_blend(&self, id: LayerId) -> BlendMode {
        self.blend.get(&id).copied().unwrap_or(BlendMode::NORMAL)
    }

    /// Display name for `id`, or `None` if never set. Round-trips through `.psy`.
    #[must_use]
    pub fn layer_name(&self, id: LayerId) -> Option<&str> {
        self.names.get(&id).map(String::as_str)
    }

    /// Set the display name for `id`. Empty strings clear the name.
    pub fn set_layer_name(&mut self, id: LayerId, name: impl Into<String>) {
        let s: String = name.into();
        if s.is_empty() {
            self.names.remove(&id);
        } else {
            self.names.insert(id, s);
        }
        self.revision = self.revision.saturating_add(1);
    }

    #[must_use]
    pub fn layer_clipping(&self, id: LayerId) -> bool {
        self.clipping.get(&id).copied().unwrap_or(false)
    }

    /// Working bit depth for layer tile stores (**P5-09**).
    #[must_use]
    pub fn working_depth(&self) -> BitDepth {
        self.working_depth
    }

    /// Convert all layer tile stores to `depth` (U8 ↔ U16 ↔ F32). Present path stays RGBA8.
    ///
    /// F32 stores samples as 0..=1 LE floats (interactive host; full linear blend
    /// compositing still follows document A2 on the composite path).
    pub fn convert_working_depth(&mut self, depth: BitDepth) -> PsyResult<()> {
        if self.working_depth == depth {
            return Ok(());
        }
        let from = self.working_depth;
        let layer_ids: Vec<LayerId> = self.order.clone();
        for id in layer_ids {
            let Some(mut old) = self.stores.remove(&id) else {
                continue;
            };
            let store_id = old.id();
            let mut new_store = TileStore::new(
                store_id,
                TileStoreSpec {
                    tile_size: self.tile_size,
                    depth,
                    channel_count: 4,
                    default_pixel: Default::default(),
                },
            )?;
            // Convert present level-0 tiles only (sparse).
            let coords: Vec<_> = old
                .present_coords()
                .into_iter()
                .filter(|c| c.level == 0)
                .collect();
            for coord in coords {
                let src = old.read(coord)?;
                let buf = new_store.write(coord)?;
                convert_tile_bytes(&src.bytes, buf, from, depth);
            }
            self.stores.insert(id, new_store);
        }
        self.working_depth = depth;
        self.revision = self.revision.saturating_add(1);
        self.last_dirty = Some(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        });
        Ok(())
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
                depth: self.working_depth,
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
            let _ = store.write(coord)?;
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
                    fill_white_rgba(b, self.working_depth);
                }
            }
        }
        self.stores.insert(id, store);
        if !self.order.contains(&id) {
            self.order.push(id);
        }
        self.visible.entry(id).or_insert(true);
        self.opacity.entry(id).or_insert(255);
        self.fill_opacity.entry(id).or_insert(255);
        self.blend.entry(id).or_insert(BlendMode::NORMAL);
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
        if !samples.len().is_multiple_of(6) {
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
            let r = stamp_dabs(
                store,
                &info.dabs,
                BrushTip {
                    diameter_px: size,
                    hardness: tip.hardness,
                },
                color,
                flow,
                brush.erase,
            )?;
            if let Some(rect) = r {
                union = Some(match union {
                    None => rect,
                    Some(u) => crate::composite::union_rect(u, rect),
                });
            }
        }
        if let Some(d) = union {
            // P3-02: expand dab dirty by exterior effects (drop shadow / outer glow / stroke).
            self.mark_dirty_with_style(d, layer);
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

    /// Fill entire layer with solid straight RGBA.
    pub fn fill_layer_solid(
        &mut self,
        id: LayerId,
        r: u8,
        g: u8,
        b: u8,
        a: u8,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let w = self.width;
        let h = self.height;
        let n = (w as usize)
            .checked_mul(h as usize)
            .and_then(|p| p.checked_mul(4))
            .ok_or_else(|| {
                PsyError::new(PsyErrorCode::InvalidDocument, "fill dimensions overflow")
            })?;
        if n > 64 * 1024 * 1024 {
            return Err(PsyError::new(
                PsyErrorCode::BudgetExceeded,
                "FillPaintLayer: canvas exceeds 64 MiB",
            ));
        }
        let mut rgba = vec![0u8; n];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = r;
            px[1] = g;
            px[2] = b;
            px[3] = a;
        }
        self.load_layer_rgba(id, 0, 0, w, h, &rgba)?;
        Ok(())
    }

    /// Flood-fill at (sx,sy) on one layer.
    ///
    /// Contiguous (default): 4-connected seed fill. Non-contiguous: every pixel
    /// within tolerance of the seed colour is filled (Paint Bucket Contiguous off).
    /// When `sample_all_layers`, seed colour is taken from the visible composite;
    /// writes still go to `id` only (`06` §4 Paint Bucket All Layers).
    pub fn flood_fill(
        &mut self,
        id: LayerId,
        sx: i32,
        sy: i32,
        r: u8,
        g: u8,
        b: u8,
        a: u8,
        tolerance: u8,
        contiguous: bool,
        sample_all_layers: bool,
        sample_size: u8,
    ) -> PsyResult<()> {
        if sx < 0 || sy < 0 || sx >= self.width || sy >= self.height {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "FloodFillPaint: seed outside canvas",
            ));
        }
        self.ensure_layer(id, false)?;
        let w = self.width as usize;
        let h = self.height as usize;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        // Match buffer: composite or active layer.
        let match_buf = if sample_all_layers {
            self.flatten_rgba(roi)?
        } else {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "flood: store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "flood flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        // Write buffer is always the target layer.
        let mut buf = if sample_all_layers {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "flood: store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "flood layer flatten failed")
                    .with_context("detail", e.to_string())
            })?
        } else {
            match_buf.clone()
        };
        let (sr, sg, sb, sa) = average_seed_rgba(&match_buf, w, h, sx, sy, sample_size);
        let seed_i = (sy as usize * w + sx as usize) * 4;
        let tol = i16::from(tolerance);
        let seed_clear = sa < 8;
        let pixel_matches = |src: &[u8], i: usize| -> bool {
            let pix_clear = src[i + 3] < 8;
            if seed_clear != pix_clear {
                return false;
            }
            let dr = (i16::from(src[i]) - i16::from(sr)).abs();
            let dg = (i16::from(src[i + 1]) - i16::from(sg)).abs();
            let db = (i16::from(src[i + 2]) - i16::from(sb)).abs();
            dr.max(dg).max(db) <= tol
        };
        if pixel_matches(&match_buf, seed_i)
            && buf[seed_i] == r
            && buf[seed_i + 1] == g
            && buf[seed_i + 2] == b
            && buf[seed_i + 3] == a
        {
            return Ok(()); // already fill colour on write layer at seed
        }
        if contiguous {
            let mut stack = vec![(sx, sy)];
            let mut visited = vec![false; w * h];
            while let Some((x, y)) = stack.pop() {
                if x < 0 || y < 0 || x >= self.width || y >= self.height {
                    continue;
                }
                let idx = y as usize * w + x as usize;
                if visited[idx] {
                    continue;
                }
                let i = idx * 4;
                if !pixel_matches(&match_buf, i) {
                    continue;
                }
                visited[idx] = true;
                buf[i] = r;
                buf[i + 1] = g;
                buf[i + 2] = b;
                buf[i + 3] = a;
                stack.push((x + 1, y));
                stack.push((x - 1, y));
                stack.push((x, y + 1));
                stack.push((x, y - 1));
            }
        } else {
            // Non-contiguous: fill every similar pixel (match on sample buffer).
            let n = w * h;
            for idx in 0..n {
                let i = idx * 4;
                if pixel_matches(&match_buf, i) {
                    buf[i] = r;
                    buf[i + 1] = g;
                    buf[i + 2] = b;
                    buf[i + 3] = a;
                }
            }
        }
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        let clip = self.layer_clipping(id);
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &buf)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        self.set_layer_clipping(id, clip);
        Ok(())
    }

    /// Copy tiles + props from `source` into `dest` (must be a fresh LayerId).
    pub fn duplicate_layer(&mut self, source: LayerId, dest: LayerId) -> PsyResult<()> {
        if source == dest {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "DuplicatePaintLayer: source == dest",
            ));
        }
        if self.stores.contains_key(&dest) {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "DuplicatePaintLayer: dest already exists",
            ));
        }
        if !self.stores.contains_key(&source) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "DuplicatePaintLayer: source missing",
            ));
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let rgba = {
            let store = self.stores.get_mut(&source).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "dup: source store")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "dup flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        let op = self.layer_opacity(source);
        let bl = self.layer_blend(source);
        let vis = self.layer_visible(source);
        let clip = self.layer_clipping(source);
        let style = self.styles.get(&source).cloned();
        let so_src = self.so_sources.get(&source).cloned();
        let src_name = self.names.get(&source).cloned();
        self.ensure_layer(dest, false)?;
        if let Some(n) = src_name {
            self.names.insert(dest, n);
        }
        self.load_layer_rgba(dest, 0, 0, self.width, self.height, &rgba)?;
        self.set_layer_blend_params(dest, Some(op), Some(bl));
        self.set_layer_visible(dest, vis);
        self.set_layer_clipping(dest, clip);
        if let Some(st) = style {
            self.styles.insert(dest, st);
        }
        // Independent clone of SO source body (instance or via-copy both need a copy).
        if let Some(body) = so_src {
            self.so_sources.insert(dest, body);
        }
        if let Some(mask) = self.so_filter_masks.get(&source).cloned() {
            self.so_filter_masks.insert(dest, mask);
        }
        if let Some(place) = self.so_placements.get(&source).copied() {
            self.so_placements.insert(dest, place);
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Crop the entire workspace to a document-space rect (**P2-29**).
    ///
    /// Re-samples every layer's tiles into the ROI and resizes the canvas.
    pub fn crop_to_rect(&mut self, x: i32, y: i32, width: i32, height: i32) -> PsyResult<()> {
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "CropPaintWorkspace: empty rect",
            ));
        }
        let x0 = x.max(0);
        let y0 = y.max(0);
        let x1 = (x + width).min(self.width).max(x0 + 1);
        let y1 = (y + height).min(self.height).max(y0 + 1);
        let cw = x1 - x0;
        let ch = y1 - y0;
        if cw < 1 || ch < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "CropPaintWorkspace: rect outside canvas",
            ));
        }
        let n = (cw as usize)
            .checked_mul(ch as usize)
            .and_then(|p| p.checked_mul(4))
            .ok_or_else(|| {
                PsyError::new(PsyErrorCode::InvalidDocument, "crop dimensions overflow")
            })?;
        if n > 64 * 1024 * 1024 {
            return Err(PsyError::new(
                PsyErrorCode::BudgetExceeded,
                "CropPaintWorkspace: result exceeds 64 MiB",
            ));
        }
        let order = self.order.clone();
        let mut payloads: Vec<(
            LayerId,
            Vec<u8>,
            u8,
            BlendMode,
            bool,
            bool,
            Option<LayerStyle>,
        )> = Vec::with_capacity(order.len());
        let roi = DocRect {
            x: x0,
            y: y0,
            width: cw,
            height: ch,
        };
        for id in &order {
            let op = self.layer_opacity(*id);
            let bl = self.layer_blend(*id);
            let vis = self.layer_visible(*id);
            let clip = self.layer_clipping(*id);
            let style = self.styles.get(id).cloned();
            let Some(store) = self.stores.get_mut(id) else {
                continue;
            };
            let rgba = flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "crop flatten failed")
                    .with_context("detail", e.to_string())
            })?;
            payloads.push((*id, rgba, op, bl, vis, clip, style));
        }
        let tile = self.tile_size;
        *self = Self::new(cw, ch, tile)?;
        for (id, rgba, op, bl, vis, clip, style) in payloads {
            self.ensure_layer(id, false)?;
            self.load_layer_rgba(id, 0, 0, cw, ch, &rgba)?;
            self.set_layer_blend_params(id, Some(op), Some(bl));
            self.set_layer_visible(id, vis);
            self.set_layer_clipping(id, clip);
            if let Some(st) = style {
                self.styles.insert(id, st);
            }
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Downscaled layer thumbnail (max edge). Straight RGBA8.
    pub fn layer_thumb(&mut self, id: LayerId, max_edge: u32) -> PsyResult<(u32, u32, Vec<u8>)> {
        let max_edge = max_edge.clamp(8, 256);
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "LayerThumb: missing layer",
            ));
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "thumb store")
        })?;
        let full = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "thumb flatten")
                .with_context("detail", e.to_string())
        })?;
        let sw = self.width.max(1) as u32;
        let sh = self.height.max(1) as u32;
        let scale = max_edge as f32 / sw.max(sh) as f32;
        let tw = ((sw as f32) * scale).round().max(1.0) as u32;
        let th = ((sh as f32) * scale).round().max(1.0) as u32;
        let mut out = vec![0u8; (tw * th * 4) as usize];
        for ty in 0..th {
            for tx in 0..tw {
                let sx = ((tx as f32 + 0.5) / tw as f32 * sw as f32).floor() as i32;
                let sy = ((ty as f32 + 0.5) / th as f32 * sh as f32).floor() as i32;
                let sx = sx.clamp(0, self.width - 1) as usize;
                let sy = sy.clamp(0, self.height - 1) as usize;
                let si = (sy * sw as usize + sx) * 4;
                let di = ((ty * tw + tx) * 4) as usize;
                out[di] = full[si];
                out[di + 1] = full[si + 1];
                out[di + 2] = full[si + 2];
                out[di + 3] = full[si + 3];
            }
        }
        Ok((tw, th, out))
    }

    /// Hard rectangular selection (**P2-14**).
    ///
    /// `mode`: `"new"` | `"add"` | `"subtract"` | `"intersect"` | `"exclude"`
    /// (`06` §3.3 combine modes; default new replaces).
    pub fn set_selection_rect(
        &mut self,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        mode: &str,
    ) -> PsyResult<()> {
        if width < 1 || height < 1 {
            if mode_is_new(mode) {
                self.selection = None;
            }
            return Ok(());
        }
        let w = self.width as usize;
        let h = self.height as usize;
        let mut incoming = vec![0u8; w * h];
        let x0 = x.max(0) as usize;
        let y0 = y.max(0) as usize;
        let x1 = ((x + width).min(self.width).max(0)) as usize;
        let y1 = ((y + height).min(self.height).max(0)) as usize;
        for yy in y0..y1 {
            for xx in x0..x1 {
                incoming[yy * w + xx] = 255;
            }
        }
        self.apply_selection_combine(&incoming, mode);
        Ok(())
    }

    /// Merge `incoming` A8 mask into `self.selection` under `mode` (`06` §3.3).
    fn apply_selection_combine(&mut self, incoming: &[u8], mode: &str) {
        let w = self.width as usize;
        let h = self.height as usize;
        let n = w * h;
        let cm = parse_combine_mode(mode);
        if matches!(cm, crate::select::CombineMode::New) || self.selection.is_none() {
            self.selection = Some(incoming[..n.min(incoming.len())].to_vec());
            if let Some(m) = self.selection.as_mut() {
                m.resize(n, 0);
            }
            return;
        }
        let existing = self.selection.as_deref().unwrap_or(&[]);
        let mut out = vec![0u8; n];
        for i in 0..n {
            let a = f32::from(existing.get(i).copied().unwrap_or(0)) / 255.0;
            let b = f32::from(incoming.get(i).copied().unwrap_or(0)) / 255.0;
            let c = crate::select::combine_coverage(cm, a, b);
            out[i] = (c * 255.0).round().clamp(0.0, 255.0) as u8;
        }
        self.selection = Some(out);
    }

    /// Drop selection mask.
    pub fn clear_selection(&mut self) {
        self.selection = None;
    }

    /// Whether a non-empty selection mask is present.
    #[must_use]
    pub fn has_selection(&self) -> bool {
        self.selection
            .as_ref()
            .is_some_and(|m| m.iter().any(|&v| v > 0))
    }

    /// Marching-ants contour segments + empty warning (**P2-16**).
    ///
    /// Returns `(segments as [x0,y0,x1,y1,…], no_pixels_above_half)`.
    #[must_use]
    pub fn selection_contour(&self) -> (Vec<f32>, bool) {
        let Some(mask) = self.selection.as_ref() else {
            return (Vec::new(), true);
        };
        let warn = no_pixels_above_half(mask);
        if warn {
            return (Vec::new(), true);
        }
        let segs = contour_segments_u8(
            self.width as u32,
            self.height as u32,
            mask,
            0,
            0,
        );
        // Cap segments to keep wire/UI budgets honest (02 §7 degradation).
        const MAX_SEGS: usize = 50_000;
        let n = segs.len().min(MAX_SEGS);
        let mut flat = Vec::with_capacity(n * 4);
        for (x0, y0, x1, y1) in segs.into_iter().take(n) {
            flat.push(x0);
            flat.push(y0);
            flat.push(x1);
            flat.push(y1);
        }
        (flat, false)
    }

    /// Axis-aligned bounds of selected pixels, or `None`.
    #[must_use]
    pub fn selection_bounds(&self) -> Option<DocRect> {
        let mask = self.selection.as_ref()?;
        let w = self.width as usize;
        let h = self.height as usize;
        if mask.len() < w * h {
            return None;
        }
        let mut min_x = w;
        let mut min_y = h;
        let mut max_x = 0usize;
        let mut max_y = 0usize;
        let mut any = false;
        for y in 0..h {
            for x in 0..w {
                if mask[y * w + x] > 0 {
                    any = true;
                    min_x = min_x.min(x);
                    min_y = min_y.min(y);
                    max_x = max_x.max(x);
                    max_y = max_y.max(y);
                }
            }
        }
        if !any {
            return None;
        }
        Some(DocRect {
            x: min_x as i32,
            y: min_y as i32,
            width: (max_x - min_x + 1) as i32,
            height: (max_y - min_y + 1) as i32,
        })
    }

    /// Magic wand: flood from seed on `layer` into selection mask (**P2-15 / P3-21**).
    ///
    /// `mode`: `"new"` | `"add"` | `"subtract"` | `"intersect"` | `"exclude"` (`06` §3.3).
    /// When `sample_all_layers`, colour is matched on the visible composite.
    /// When `anti_alias`, softens the binary edge (`06` §3.6 geometric approx).
    /// `sample_size` is the odd box (1/3/5/11/31) used to average the seed colour.
    pub fn magic_wand(
        &mut self,
        id: LayerId,
        sx: i32,
        sy: i32,
        tolerance: u8,
        contiguous: bool,
        mode: &str,
        sample_all_layers: bool,
        anti_alias: bool,
        sample_size: u8,
    ) -> PsyResult<()> {
        if sx < 0 || sy < 0 || sx >= self.width || sy >= self.height {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "MagicWand: seed outside canvas",
            ));
        }
        self.ensure_layer(id, false)?;
        let w = self.width as usize;
        let h = self.height as usize;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let buf = if sample_all_layers {
            self.flatten_rgba(roi)?
        } else {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "wand: store missing")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "wand flatten failed")
                    .with_context("detail", e.to_string())
            })?
        };
        // Seed colour: unweighted box mean over sample_size (`06` §3.6).
        let (sr, sg, sb, sa) = average_seed_rgba(&buf, w, h, sx, sy, sample_size);
        let tol = i16::from(tolerance);
        // Chebyshev on RGB only; alpha: transparent never matches opaque (`06` §3.6).
        let seed_clear = sa < 8;
        let matches = |buf: &[u8], i: usize| -> bool {
            let a = buf[i + 3];
            let pix_clear = a < 8;
            if seed_clear != pix_clear {
                return false;
            }
            let dr = (i16::from(buf[i]) - i16::from(sr)).abs();
            let dg = (i16::from(buf[i + 1]) - i16::from(sg)).abs();
            let db = (i16::from(buf[i + 2]) - i16::from(sb)).abs();
            dr.max(dg).max(db) <= tol
        };
        let mut mask = vec![0u8; w * h];
        if contiguous {
            let mut stack = vec![(sx, sy)];
            let mut visited = vec![false; w * h];
            while let Some((x, y)) = stack.pop() {
                if x < 0 || y < 0 || x >= self.width || y >= self.height {
                    continue;
                }
                let idx = y as usize * w + x as usize;
                if visited[idx] {
                    continue;
                }
                let i = idx * 4;
                if !matches(&buf, i) {
                    continue;
                }
                visited[idx] = true;
                mask[idx] = 255;
                stack.push((x + 1, y));
                stack.push((x - 1, y));
                stack.push((x, y + 1));
                stack.push((x, y - 1));
            }
        } else {
            for idx in 0..(w * h) {
                if matches(&buf, idx * 4) {
                    mask[idx] = 255;
                }
            }
        }
        if anti_alias {
            let hard = CoverageBuffer {
                width: w as u32,
                height: h as u32,
                data: mask,
            };
            mask = soft_selection_edge(&hard).data;
        }
        self.apply_selection_combine(&mask, mode);
        Ok(())
    }

    /// Fill selected pixels on a layer (or entire layer if no selection).
    pub fn fill_layer_masked(
        &mut self,
        id: LayerId,
        r: u8,
        g: u8,
        b: u8,
        a: u8,
    ) -> PsyResult<()> {
        if self.selection.is_none() {
            return self.fill_layer_solid(id, r, g, b, a);
        }
        self.ensure_layer(id, false)?;
        let w = self.width as usize;
        let h = self.height as usize;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "fill mask: store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "fill mask flatten")
                .with_context("detail", e.to_string())
        })?;
        let mask = self.selection.as_ref().ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "selection vanished")
        })?;
        for idx in 0..(w * h) {
            let m = mask.get(idx).copied().unwrap_or(0);
            if m == 0 {
                continue;
            }
            let i = idx * 4;
            // Soft mask: lerp toward fill by coverage.
            if m == 255 {
                buf[i] = r;
                buf[i + 1] = g;
                buf[i + 2] = b;
                buf[i + 3] = a;
            } else {
                let t = f32::from(m) / 255.0;
                buf[i] = (f32::from(buf[i]) * (1.0 - t) + f32::from(r) * t).round() as u8;
                buf[i + 1] = (f32::from(buf[i + 1]) * (1.0 - t) + f32::from(g) * t).round() as u8;
                buf[i + 2] = (f32::from(buf[i + 2]) * (1.0 - t) + f32::from(b) * t).round() as u8;
                buf[i + 3] = (f32::from(buf[i + 3]) * (1.0 - t) + f32::from(a) * t).round() as u8;
            }
        }
        self.reload_layer_rgba(id, &buf)?;
        Ok(())
    }

    /// Elliptical hard selection (**P2-14**). `mode` as in `set_selection_rect`.
    pub fn set_selection_ellipse(
        &mut self,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
        mode: &str,
    ) -> PsyResult<()> {
        if width < 1 || height < 1 {
            if mode_is_new(mode) {
                self.selection = None;
            }
            return Ok(());
        }
        let w = self.width as usize;
        let h = self.height as usize;
        let mut mask = vec![0u8; w * h];
        let cx = x as f32 + width as f32 * 0.5;
        let cy = y as f32 + height as f32 * 0.5;
        let rx = (width as f32 * 0.5).max(1e-3);
        let ry = (height as f32 * 0.5).max(1e-3);
        for yy in 0..h {
            for xx in 0..w {
                let nx = (xx as f32 + 0.5 - cx) / rx;
                let ny = (yy as f32 + 0.5 - cy) / ry;
                if nx * nx + ny * ny <= 1.0 {
                    mask[yy * w + xx] = 255;
                }
            }
        }
        self.apply_selection_combine(&mask, mode);
        Ok(())
    }

    /// Polygonal selection from flat `[x0,y0,x1,y1,…]` (**P2-14** lasso).
    /// `mode`: new|add|subtract|intersect|exclude (`06` §3.3).
    pub fn set_selection_polygon(&mut self, coords: &[i32], mode: &str) -> PsyResult<()> {
        if coords.len() < 6 || !coords.len().is_multiple_of(2) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SetSelectionPolygon: need ≥3 points",
            ));
        }
        let mut pts: Vec<(f32, f32)> = Vec::with_capacity(coords.len() / 2);
        for c in coords.chunks_exact(2) {
            pts.push((c[0] as f32, c[1] as f32));
        }
        let w = self.width as usize;
        let h = self.height as usize;
        let mut mask = vec![0u8; w * h];
        for yy in 0..h {
            for xx in 0..w {
                if crate::select::tools::point_in_poly(&pts, xx as f32 + 0.5, yy as f32 + 0.5) {
                    mask[yy * w + xx] = 255;
                }
            }
        }
        self.apply_selection_combine(&mask, mode);
        Ok(())
    }

    /// Modify selection mask (**P2-17 / P3-21**, `06` §3.10).
    ///
    /// `op`: invert | expand | contract | feather | smooth | grow | border | similar
    ///
    /// **Grow** ≠ **Expand**: Grow is contiguous colour from seeds; Expand is Euclidean EDT.
    /// **Feather** ≠ **Smooth**: Feather is Gaussian blur (fractional); Smooth is majority.
    /// `at_canvas_bounds`: Expand/Contract treat canvas edge as boundary (default true).
    pub fn modify_selection(&mut self, op: &str, param: f32) -> PsyResult<()> {
        self.modify_selection_ex(op, param, true)
    }

    /// Modify selection with canvas-bounds control for Expand/Contract.
    pub fn modify_selection_ex(
        &mut self,
        op: &str,
        param: f32,
        at_canvas_bounds: bool,
    ) -> PsyResult<()> {
        let op = op.trim().to_ascii_lowercase();
        if op == "similar" {
            return self.similar_select(param.max(1.0));
        }
        if op == "grow" {
            return self.grow_select(param.max(1.0));
        }
        if op == "invert" {
            let w = self.width as usize;
            let h = self.height as usize;
            let mut mask = self
                .selection
                .clone()
                .unwrap_or_else(|| vec![0u8; w * h]);
            if mask.len() < w * h {
                mask.resize(w * h, 0);
            }
            for v in &mut mask {
                *v = (inverse_coverage(f32::from(*v) / 255.0) * 255.0).round() as u8;
            }
            self.selection = Some(mask);
            return Ok(());
        }
        let Some(sel) = self.selection.as_ref() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "modify selection: no selection",
            ));
        };
        let mut cov = CoverageBuffer {
            width: self.width as u32,
            height: self.height as u32,
            data: sel.clone(),
        };
        let r = param.round() as i32;
        match op.as_str() {
            "expand" => expand_selection_ex(&mut cov, r.max(1), at_canvas_bounds),
            "contract" => contract_selection_ex(&mut cov, r.max(1), at_canvas_bounds),
            "feather" => feather_selection(&mut cov, r.max(1)),
            "smooth" => smooth_selection(&mut cov, r.max(1)),
            "border" => {
                cov = border_selection(&cov, r.max(1));
            }
            other => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("unknown selection op: {other}"),
                ));
            }
        }
        self.selection = Some(cov.data);
        Ok(())
    }

    /// Grow — contiguous colour expand from the current selection (**P3-21**).
    pub fn grow_select(&mut self, fuzziness: f32) -> PsyResult<()> {
        let Some(sel) = self.selection.clone() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "grow: no selection",
            ));
        };
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let buf = self.flatten_rgba(roi)?;
        let seed = CoverageBuffer {
            width: self.width as u32,
            height: self.height as u32,
            data: sel,
        };
        let out = grow_colour_contiguous(
            self.width as u32,
            self.height as u32,
            &buf,
            &seed,
            fuzziness.max(0.0),
        );
        self.selection = Some(out.data);
        Ok(())
    }

    /// Selection from layer alpha (Load Transparency) (**P2-17**).
    pub fn select_layer_transparency(&mut self, id: LayerId) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "select alpha: store")
        })?;
        let buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "select alpha flatten")
                .with_context("detail", e.to_string())
        })?;
        let n = (self.width as usize) * (self.height as usize);
        let mut mask = vec![0u8; n];
        for i in 0..n {
            mask[i] = buf[i * 4 + 3];
        }
        self.selection = Some(mask);
        Ok(())
    }

    /// Similar — expand current selection by colour match on the composite (**P3-21**).
    pub fn similar_select(&mut self, fuzziness: f32) -> PsyResult<()> {
        let Some(sel) = self.selection.clone() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "similar: no selection",
            ));
        };
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        // Sample against full flatten (matches Photoshop Similar on the composite).
        let buf = self.flatten_rgba(roi)?;
        let seed = CoverageBuffer {
            width: self.width as u32,
            height: self.height as u32,
            data: sel,
        };
        let m = similar_selection(
            self.width as u32,
            self.height as u32,
            &buf,
            &seed,
            fuzziness.max(0.0),
        );
        self.selection = Some(m.data);
        Ok(())
    }

    /// Build selection from one layer channel plane (**P3-24**).
    ///
    /// `channel`: 0=R, 1=G, 2=B, 3=A, 4=luminance (Rec.709 of RGB composite plane).
    /// Values become the selection mask A8. When `invert`, coverage is complemented.
    pub fn select_layer_channel(&mut self, id: LayerId, channel: u8) -> PsyResult<()> {
        self.select_layer_channel_ex(id, channel, false)
    }

    /// Extended channel→selection with invert (**P3-24**).
    pub fn select_layer_channel_ex(
        &mut self,
        id: LayerId,
        channel: u8,
        invert: bool,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "SelectLayerChannel: missing layer",
            ));
        }
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let rgba = {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "store missing after contains_key")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "flatten for channel select failed")
                    .with_context("detail", e.to_string())
            })?
        };
        let n = (self.width as usize).saturating_mul(self.height as usize);
        let mut mask = vec![0u8; n];
        if channel >= 4 {
            // Composite luminance (Rec.709) — Channels panel RGB row.
            for i in 0..n {
                let o = i * 4;
                let r = f32::from(rgba[o]);
                let g = f32::from(rgba[o + 1]);
                let b = f32::from(rgba[o + 2]);
                let y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                mask[i] = y.round().clamp(0.0, 255.0) as u8;
            }
        } else {
            let ch = channel as usize;
            for i in 0..n {
                mask[i] = rgba[i * 4 + ch];
            }
        }
        if invert {
            for v in &mut mask {
                *v = 255u8.saturating_sub(*v);
            }
        }
        self.selection = Some(mask);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Quick Selection brush dab: seed at (x,y) then expand by colour (**P3-21**).
    ///
    /// `mode`: `"add"` (default grow into selection) | `"subtract"` (carve) |
    /// `"new"` (replace). Add seeds from the existing mask so the region grows.
    pub fn quick_select(
        &mut self,
        id: LayerId,
        x: i32,
        y: i32,
        fuzziness: f32,
        radius: i32,
        mode: &str,
        sample_all_layers: bool,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let w = self.width as u32;
        let h = self.height as u32;
        let wu = self.width as usize;
        let hu = self.height as usize;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let rgba = if sample_all_layers {
            self.flatten_rgba(roi)?
        } else {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "quick select store")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "quick select flatten")
                    .with_context("detail", e.to_string())
            })?
        };
        // Default empty mode string / "add" → grow (PS Quick Select default).
        let m = mode.trim().to_ascii_lowercase();
        let grow = matches!(m.as_str(), "" | "add" | "grow" | "union");
        let subtract = matches!(m.as_str(), "subtract" | "sub");
        let mut seed = CoverageBuffer {
            width: w,
            height: h,
            data: if grow {
                self.selection
                    .clone()
                    .unwrap_or_else(|| vec![0u8; wu * hu])
            } else {
                vec![0u8; wu * hu]
            },
        };
        if seed.data.len() < wu * hu {
            seed.data.resize(wu * hu, 0);
        }
        // Paint a small disk seed at click.
        let r = radius.max(1);
        let r2 = r * r;
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy > r2 {
                    continue;
                }
                let px = x + dx;
                let py = y + dy;
                if px < 0 || py < 0 || px >= self.width || py >= self.height {
                    continue;
                }
                seed.data[(py as usize) * wu + (px as usize)] = 255;
            }
        }
        let out = quick_select_expand(w, h, &rgba, &seed, fuzziness.max(1.0), r);
        if grow {
            // Expanded already includes prior selection seeds.
            self.selection = Some(out.data);
        } else if subtract {
            // Carve the expanded dab region out of the existing mask.
            self.apply_selection_combine(&out.data, "subtract");
        } else {
            // new / replace
            self.selection = Some(out.data);
        }
        Ok(())
    }

    /// Colour Range selection from a layer (**P3-21**, `06` §3.8).
    ///
    /// `extra_rgb` is packed RGB triples (length multiple of 3) added to the
    /// primary `(r,g,b)` sample. When `preset` is non-empty, hue/tonal/skin
    /// presets replace sample-colour matching.
    /// `sample_xy` is packed doc-space positions (x0,y0,…) for localized clusters;
    /// `localized_range` is R ∈ [0, 100] (% of canvas diagonal; 0 = off).
    pub fn colour_range_select(
        &mut self,
        id: LayerId,
        r: u8,
        g: u8,
        b: u8,
        fuzziness: f32,
        extra_rgb: &[u8],
        invert: bool,
        preset: &str,
        sample_xy: &[f32],
        localized_range: f32,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "colour range store")
        })?;
        let buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "colour range flatten")
                .with_context("detail", e.to_string())
        })?;
        let w = self.width as u32;
        let h = self.height as u32;
        let f = fuzziness.max(0.0);
        let m = if let Some(p) = ColourRangePreset::parse(preset) {
            colour_range_preset_mask(w, h, &buf, p, f, invert)
        } else {
            let mut samples: Vec<[u8; 3]> = vec![[r, g, b]];
            let mut i = 0usize;
            while i + 2 < extra_rgb.len() {
                samples.push([extra_rgb[i], extra_rgb[i + 1], extra_rgb[i + 2]]);
                i += 3;
            }
            let mut xy: Vec<(f32, f32)> = Vec::new();
            let mut j = 0usize;
            while j + 1 < sample_xy.len() {
                xy.push((sample_xy[j], sample_xy[j + 1]));
                j += 2;
            }
            colour_range_mask_samples_localized(
                w,
                h,
                &buf,
                &samples,
                f,
                invert,
                &xy,
                localized_range,
            )
        };
        self.selection = Some(m.data);
        Ok(())
    }

    /// Linear (or radial) two-stop gradient fill on a layer (**P2-25**).
    pub fn apply_gradient(
        &mut self,
        id: LayerId,
        x0: f32,
        y0: f32,
        x1: f32,
        y1: f32,
        c0: [u8; 4],
        c1: [u8; 4],
        radial: bool,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let w = self.width as usize;
        let h = self.height as usize;
        let dx = x1 - x0;
        let dy = y1 - y0;
        let len2 = (dx * dx + dy * dy).max(1e-6);
        let len = len2.sqrt();
        let mut rgba = vec![0u8; w * h * 4];
        let mask = self.selection.clone();
        for y in 0..h {
            for x in 0..w {
                let fx = x as f32 + 0.5;
                let fy = y as f32 + 0.5;
                let t = if radial {
                    (((fx - x0).powi(2) + (fy - y0).powi(2)).sqrt() / len).clamp(0.0, 1.0)
                } else {
                    (((fx - x0) * dx + (fy - y0) * dy) / len2).clamp(0.0, 1.0)
                };
                let i = (y * w + x) * 4;
                let lerp = |a: u8, b: u8| -> u8 {
                    (f32::from(a) * (1.0 - t) + f32::from(b) * t).round() as u8
                };
                let mut out = [
                    lerp(c0[0], c1[0]),
                    lerp(c0[1], c1[1]),
                    lerp(c0[2], c1[2]),
                    lerp(c0[3], c1[3]),
                ];
                if let Some(ref m) = mask {
                    let cov = m.get(y * w + x).copied().unwrap_or(0);
                    if cov == 0 {
                        continue; // leave transparent (will composite over existing below)
                    }
                    if cov < 255 {
                        let t2 = f32::from(cov) / 255.0;
                        out[3] = (f32::from(out[3]) * t2).round() as u8;
                    }
                }
                rgba[i] = out[0];
                rgba[i + 1] = out[1];
                rgba[i + 2] = out[2];
                rgba[i + 3] = out[3];
            }
        }
        // If masked, composite gradient over existing layer pixels.
        if mask.is_some() {
            let roi = DocRect {
                x: 0,
                y: 0,
                width: self.width,
                height: self.height,
            };
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "grad store")
            })?;
            let mut base = flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "grad flatten")
                    .with_context("detail", e.to_string())
            })?;
            composite_layer_over_rgba8(&rgba, &mut base, 255, BlendMode::NORMAL);
            self.reload_layer_rgba(id, &base)?;
        } else {
            self.reload_layer_rgba(id, &rgba)?;
        }
        Ok(())
    }

    /// Flip all layers (+ selection) horizontally and/or vertically (**P2-28**).
    pub fn flip(&mut self, horizontal: bool, vertical: bool) -> PsyResult<()> {
        if !horizontal && !vertical {
            return Ok(());
        }
        let w = self.width;
        let h = self.height;
        let order = self.order.clone();
        for id in order {
            let rgba = self.flatten_one(id)?;
            let flipped = flip_rgba8(w, h, &rgba, horizontal, vertical);
            self.reload_layer_rgba(id, &flipped)?;
        }
        if let Some(sel) = self.selection.take() {
            self.selection = Some(flip_a8(w, h, &sel, horizontal, vertical));
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Flip a single layer's pixels (full canvas AABB) H and/or V.
    /// Used by Actions `flipLayer` play; UI Transform flip records the same.
    pub fn flip_layer(
        &mut self,
        id: LayerId,
        horizontal: bool,
        vertical: bool,
    ) -> PsyResult<()> {
        if !horizontal && !vertical {
            return Ok(());
        }
        self.ensure_layer(id, false)?;
        let w = self.width;
        let h = self.height;
        let rgba = self.flatten_one(id)?;
        let flipped = flip_rgba8(w, h, &rgba, horizontal, vertical);
        self.reload_layer_rgba(id, &flipped)?;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Rotate canvas 90° clockwise `quarters` times (1..=3) (**P2-28**).
    pub fn rotate_90(&mut self, quarters: i32) -> PsyResult<()> {
        let q = quarters.rem_euclid(4);
        if q == 0 {
            return Ok(());
        }
        for _ in 0..q {
            let old_w = self.width;
            let old_h = self.height;
            let order = self.order.clone();
            let mut payloads: Vec<(LayerId, Vec<u8>, u8, BlendMode, bool, bool, Option<LayerStyle>)> =
                Vec::new();
            for id in &order {
                let rgba = self.flatten_one(*id)?;
                let rot = rotate90_cw_rgba8(old_w, old_h, &rgba);
                let op = self.layer_opacity(*id);
                let bl = self.layer_blend(*id);
                let vis = self.layer_visible(*id);
                let clip = self.layer_clipping(*id);
                let style = self.styles.get(id).cloned();
                payloads.push((*id, rot, op, bl, vis, clip, style));
            }
            let sel = self.selection.take().map(|s| rotate90_cw_a8(old_w, old_h, &s));
            let tile = self.tile_size;
            *self = Self::new(old_h, old_w, tile)?;
            for (id, rgba, op, bl, vis, clip, style) in payloads {
                self.ensure_layer(id, false)?;
                self.load_layer_rgba(id, 0, 0, self.width, self.height, &rgba)?;
                self.set_layer_blend_params(id, Some(op), Some(bl));
                self.set_layer_visible(id, vis);
                self.set_layer_clipping(id, clip);
                if let Some(st) = style {
                    self.styles.insert(id, st);
                }
            }
            self.selection = sel;
        }
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Resize canvas with resampling (**P2-28**).
    pub fn resize(
        &mut self,
        new_w: i32,
        new_h: i32,
        mode: &str,
    ) -> PsyResult<()> {
        if new_w < 1 || new_h < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "resize: empty size",
            ));
        }
        let rm = match mode.trim().to_ascii_lowercase().as_str() {
            "nearest" => ResampleMode::Nearest,
            "bicubic" => ResampleMode::Bicubic,
            _ => ResampleMode::Bilinear,
        };
        let old_w = self.width;
        let old_h = self.height;
        let order = self.order.clone();
        let mut payloads: Vec<(LayerId, Vec<u8>, u8, BlendMode, bool, bool, Option<LayerStyle>)> =
            Vec::new();
        for id in &order {
            let rgba = self.flatten_one(*id)?;
            let out = resample::resize_rgba8(
                old_w as u32,
                old_h as u32,
                &rgba,
                new_w as u32,
                new_h as u32,
                rm,
            )
            .map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "resize failed").with_context("detail", e)
            })?;
            let op = self.layer_opacity(*id);
            let bl = self.layer_blend(*id);
            let vis = self.layer_visible(*id);
            let clip = self.layer_clipping(*id);
            let style = self.styles.get(id).cloned();
            payloads.push((*id, out, op, bl, vis, clip, style));
        }
        let sel = if let Some(s) = self.selection.take() {
            // Nearest-neighbour resize for mask.
            let mut m = vec![0u8; (new_w * new_h) as usize];
            for y in 0..new_h {
                for x in 0..new_w {
                    let sx = ((x as f32 + 0.5) * old_w as f32 / new_w as f32).floor() as i32;
                    let sy = ((y as f32 + 0.5) * old_h as f32 / new_h as f32).floor() as i32;
                    let sx = sx.clamp(0, old_w - 1) as usize;
                    let sy = sy.clamp(0, old_h - 1) as usize;
                    m[(y * new_w + x) as usize] = s[sy * old_w as usize + sx];
                }
            }
            Some(m)
        } else {
            None
        };
        let tile = self.tile_size;
        *self = Self::new(new_w, new_h, tile)?;
        for (id, rgba, op, bl, vis, clip, style) in payloads {
            self.ensure_layer(id, false)?;
            self.load_layer_rgba(id, 0, 0, new_w, new_h, &rgba)?;
            self.set_layer_blend_params(id, Some(op), Some(bl));
            self.set_layer_visible(id, vis);
            self.set_layer_clipping(id, clip);
            if let Some(st) = style {
                self.styles.insert(id, st);
            }
        }
        self.selection = sel;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Background Eraser dab: clear pixels similar to the sample under the brush
    /// centre within `tolerance` (**P3-21**).
    pub fn background_eraser_dab(
        &mut self,
        id: LayerId,
        x: f32,
        y: f32,
        radius: f32,
        tolerance: f32,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let r = radius.max(0.5).ceil() as i32;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "bg-eraser store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "bg-eraser flatten")
                .with_context("detail", e.to_string())
        })?;
        let wu = self.width as usize;
        let cx = x.round() as i32;
        let cy = y.round() as i32;
        if cx < 0 || cy < 0 || cx >= self.width || cy >= self.height {
            return Ok(());
        }
        let si = (cy as usize * wu + cx as usize) * 4;
        if si + 3 >= buf.len() {
            return Ok(());
        }
        let sr = buf[si];
        let sg = buf[si + 1];
        let sb = buf[si + 2];
        let tol = tolerance.max(0.0);
        let tol2 = tol * tol;
        let r2 = r * r;
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy > r2 {
                    continue;
                }
                let px = cx + dx;
                let py = cy + dy;
                if px < 0 || py < 0 || px >= self.width || py >= self.height {
                    continue;
                }
                let i = (py as usize * wu + px as usize) * 4;
                if i + 3 >= buf.len() || buf[i + 3] == 0 {
                    continue;
                }
                let dr = f32::from(buf[i]) - f32::from(sr);
                let dg = f32::from(buf[i + 1]) - f32::from(sg);
                let db = f32::from(buf[i + 2]) - f32::from(sb);
                if dr * dr + dg * dg + db * db <= tol2 {
                    // Soft falloff at edge
                    let dist = ((dx * dx + dy * dy) as f32).sqrt();
                    let t = 1.0 - (dist / (r as f32 + 1e-3)).clamp(0.0, 1.0);
                    let a = f32::from(buf[i + 3]) * (1.0 - t);
                    buf[i + 3] = a.round().clamp(0.0, 255.0) as u8;
                    if buf[i + 3] == 0 {
                        buf[i] = 0;
                        buf[i + 1] = 0;
                        buf[i + 2] = 0;
                    }
                }
            }
        }
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        self.stores.remove(&id);
        self.order.retain(|lid| *lid != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &buf)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        self.mark_dirty_with_style(
            DocRect {
                x: (cx - r - 1).max(0),
                y: (cy - r - 1).max(0),
                width: (r * 2 + 2).min(self.width),
                height: (r * 2 + 2).min(self.height),
            },
            id,
        );
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Spot heal dab: proximity-match or create-texture fill of a disk (**P3-22**).
    /// `diffusion` 1..=7 (0 → default 5) smooths boundary BC (`06` §4.4).
    pub fn spot_heal_dab(
        &mut self,
        id: LayerId,
        x: f32,
        y: f32,
        radius: f32,
        create_texture: bool,
        diffusion: u8,
    ) -> PsyResult<()> {
        self.heal_family_dab(id, |buf, w, h| {
            let r = radius.max(0.5).ceil() as i32;
            let mode = if create_texture {
                crate::paint::heal::SpotHealMode::CreateTexture
            } else {
                crate::paint::heal::SpotHealMode::Proximity
            };
            crate::paint::heal::spot_heal_rgba8_mode_ex(
                buf,
                w,
                h,
                x.round() as i32,
                y.round() as i32,
                r,
                mode,
                diffusion,
            );
            (x, y, r)
        })
    }

    /// Healing brush dab with source offset (**P3-22**).
    ///
    /// When `sample_all_layers`, source colour is taken from the visible composite
    /// while destination writes stay on the active layer.
    /// When `use_pattern` + `pattern_id`, `g` is tiled from a defined pattern
    /// (Source: Pattern — `06` §4.4).
    /// `diffusion` 1..=7 (0 → default 5).
    pub fn heal_dab(
        &mut self,
        id: LayerId,
        dx: f32,
        dy: f32,
        sx: f32,
        sy: f32,
        radius: f32,
        sample_all_layers: bool,
        diffusion: u8,
        use_pattern: bool,
        pattern_id: &str,
    ) -> PsyResult<()> {
        let r = radius.max(0.5).ceil() as i32;
        let dxi = dx.round() as i32;
        let dyi = dy.round() as i32;
        let sxi = sx.round() as i32;
        let syi = sy.round() as i32;
        // Pattern source wins over sample-all when both set (PS Source: Pattern).
        if use_pattern && !pattern_id.is_empty() {
            let pattern_plane = self.tile_pattern_plane(pattern_id)?;
            return self.heal_family_dab(id, |buf, w, h| {
                crate::paint::heal::heal_dab_rgba8_ex(
                    buf,
                    Some(pattern_plane.as_slice()),
                    w,
                    h,
                    dxi,
                    dyi,
                    sxi,
                    syi,
                    r,
                    diffusion,
                );
                (dx, dy, r)
            });
        }
        if !sample_all_layers {
            return self.heal_family_dab(id, |buf, w, h| {
                crate::paint::heal::heal_dab_rgba8_ex(
                    buf,
                    None,
                    w,
                    h,
                    dxi,
                    dyi,
                    sxi,
                    syi,
                    r,
                    diffusion,
                );
                (dx, dy, r)
            });
        }
        // Sample-all: composite as immutable source, write active layer.
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let composite = self.flatten_rgba(roi)?;
        self.heal_family_dab(id, |buf, w, h| {
            crate::paint::heal::heal_dab_rgba8_ex(
                buf,
                Some(composite.as_slice()),
                w,
                h,
                dxi,
                dyi,
                sxi,
                syi,
                r,
                diffusion,
            );
            (dx, dy, r)
        })
    }

    /// Tile a defined pattern across the full canvas as an RGBA plane (heal Source: Pattern).
    fn tile_pattern_plane(&self, pattern_id: &str) -> PsyResult<Vec<u8>> {
        let def = self.patterns.get(pattern_id).cloned().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                format!("HealPattern: unknown pattern {pattern_id}"),
            )
        })?;
        let w = self.width.max(1) as usize;
        let h = self.height.max(1) as usize;
        let mut plane = vec![0u8; w * h * 4];
        for y in 0..h {
            for x in 0..w {
                let c = crate::document::sample_pattern_rgba(
                    &def,
                    x as f32,
                    y as f32,
                    1.0,
                );
                let o = (y * w + x) * 4;
                plane[o] = c[0];
                plane[o + 1] = c[1];
                plane[o + 2] = c[2];
                plane[o + 3] = c[3];
            }
        }
        Ok(plane)
    }

    /// Red-eye correction at a point (**P3-22**).
    pub fn red_eye_dab(
        &mut self,
        id: LayerId,
        x: f32,
        y: f32,
        radius: f32,
        strength: f32,
    ) -> PsyResult<()> {
        self.heal_family_dab(id, |buf, w, h| {
            let r = radius.max(0.5).ceil() as i32;
            crate::paint::heal::red_eye_rgba8(
                buf,
                w,
                h,
                x.round() as i32,
                y.round() as i32,
                r,
                strength.clamp(0.0, 1.0),
            );
            (x, y, r)
        })
    }

    /// Patch: copy / heal-blend pixels (**P3-22**).
    ///
    /// **Source mode** (`destination = false`): fill the selection from
    /// `selection_origin + (off_x, off_y)`.
    /// **Destination mode** (`destination = true`): copy the selection to
    /// `selection_origin + (off_x, off_y)` (selection is the source patch).
    /// Honours soft selection coverage when present (Source mode only —
    /// Destination applies feather at the dest rect).
    /// `diffusion` 1..=7 widens heal edge band (0 → 5).
    /// `transparent` skips source-alpha-zero pixels.
    /// `use_pattern` fills from a defined pattern (tiled) instead of image offset.
    pub fn patch_selection(
        &mut self,
        id: LayerId,
        off_x: i32,
        off_y: i32,
        feather: i32,
        heal: bool,
        sample_all_layers: bool,
        destination: bool,
        diffusion: u8,
        transparent: bool,
        use_pattern: bool,
        pattern_id: &str,
    ) -> PsyResult<()> {
        let b = self.selection_bounds().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                "PatchSelection: empty selection",
            )
        })?;
        self.ensure_layer(id, false)?;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let pattern_plane = if use_pattern && !pattern_id.is_empty() {
            Some(self.tile_pattern_plane(pattern_id)?)
        } else {
            None
        };
        let composite = if pattern_plane.is_none() && sample_all_layers {
            Some(self.flatten_rgba(roi)?)
        } else {
            None
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "patch store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "patch flatten")
                .with_context("detail", e.to_string())
        })?;
        let w = u32::try_from(self.width).unwrap_or(0);
        let h = u32::try_from(self.height).unwrap_or(0);
        let sel = if destination {
            None
        } else {
            self.selection.as_deref()
        };
        // Use Pattern: source is pattern plane at selection origin (off ignored).
        let (src_x, src_y, dst_x, dst_y) = if use_pattern {
            (b.x, b.y, b.x, b.y)
        } else if destination {
            (b.x, b.y, b.x + off_x, b.y + off_y)
        } else {
            (b.x + off_x, b.y + off_y, b.x, b.y)
        };
        let external = pattern_plane
            .as_deref()
            .or(composite.as_deref());
        crate::paint::heal::patch_ex_rgba8_full(
            &mut buf,
            external,
            w,
            h,
            src_x,
            src_y,
            dst_x,
            dst_y,
            b.width,
            b.height,
            feather.max(0),
            heal,
            sel,
            diffusion,
            transparent,
        );
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        self.stores.remove(&id);
        self.order.retain(|lid| *lid != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &buf)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        let d = if destination {
            DocRect {
                x: dst_x,
                y: dst_y,
                width: b.width,
                height: b.height,
            }
        } else {
            b
        };
        self.mark_dirty_with_style(d, id);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    fn heal_family_dab<F>(&mut self, id: LayerId, apply: F) -> PsyResult<()>
    where
        F: FnOnce(&mut [u8], u32, u32) -> (f32, f32, i32),
    {
        self.ensure_layer(id, false)?;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "heal store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "heal flatten")
                .with_context("detail", e.to_string())
        })?;
        let w = u32::try_from(self.width).unwrap_or(0);
        let h = u32::try_from(self.height).unwrap_or(0);
        let (cx, cy, r) = apply(&mut buf, w, h);
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        self.stores.remove(&id);
        self.order.retain(|lid| *lid != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &buf)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        // load_layer_rgba already expanded full-canvas dirty; re-mark the dab ROI
        // so ROI present stays tight but still includes exterior styles.
        self.last_dirty = None;
        self.mark_dirty_with_style(
            DocRect {
                x: (cx as i32 - r - 2).max(0),
                y: (cy as i32 - r - 2).max(0),
                width: (r * 2 + 4).min(self.width),
                height: (r * 2 + 4).min(self.height),
            },
            id,
        );
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Clone stamp: copy a circular patch from `(sx,sy)` onto `(dx,dy)` (**P2-24**).
    ///
    /// When `sample_all_layers`, source pixels come from the visible composite while
    /// writes stay on the active layer (Current Layer vs All Layers — `06` §4.5).
    pub fn clone_stamp_dab(
        &mut self,
        id: LayerId,
        dx: f32,
        dy: f32,
        sx: f32,
        sy: f32,
        radius: f32,
        hardness: f32,
        flow: f32,
        sample_all_layers: bool,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let r = radius.max(0.5);
        let hard = hardness.clamp(0.0, 1.0);
        let fl = flow.clamp(0.0, 1.0);
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        // Composite source when Sample All Layers; else pre-dab active layer.
        let composite_src = if sample_all_layers {
            Some(self.flatten_rgba(roi)?)
        } else {
            None
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "clone store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "clone flatten")
                .with_context("detail", e.to_string())
        })?;
        let src_snap = composite_src.unwrap_or_else(|| buf.clone());
        let w = self.width as usize;
        let h = self.height as usize;
        let r_i = r.ceil() as i32;
        let dx_i = dx.round() as i32;
        let dy_i = dy.round() as i32;
        let sx_i = sx.round() as i32;
        let sy_i = sy.round() as i32;
        for oy in -r_i..=r_i {
            for ox in -r_i..=r_i {
                let dist = ((ox * ox + oy * oy) as f32).sqrt();
                if dist > r {
                    continue;
                }
                let fall = if hard >= 0.999 {
                    1.0
                } else {
                    let t = (dist / r).clamp(0.0, 1.0);
                    let edge = 1.0 - hard;
                    if t <= hard {
                        1.0
                    } else {
                        1.0 - ((t - hard) / edge.max(1e-6)).clamp(0.0, 1.0)
                    }
                };
                let m = fall * fl;
                if m <= 0.0 {
                    continue;
                }
                let px = dx_i + ox;
                let py = dy_i + oy;
                let qx = sx_i + ox;
                let qy = sy_i + oy;
                if px < 0 || py < 0 || px >= self.width || py >= self.height {
                    continue;
                }
                if qx < 0 || qy < 0 || qx >= self.width || qy >= self.height {
                    continue;
                }
                let di = (py as usize * w + px as usize) * 4;
                let si = (qy as usize * w + qx as usize) * 4;
                for c in 0..4 {
                    let d = f32::from(buf[di + c]);
                    let s = f32::from(src_snap[si + c]);
                    buf[di + c] = (d * (1.0 - m) + s * m).round().clamp(0.0, 255.0) as u8;
                }
            }
        }
        let _ = h;
        self.reload_layer_rgba(id, &buf)?;
        Ok(())
    }

    /// Smudge: smear pixels from `(x0,y0)` toward `(x1,y1)` (**P2-24**).
    pub fn smudge_segment(
        &mut self,
        id: LayerId,
        x0: f32,
        y0: f32,
        x1: f32,
        y1: f32,
        radius: f32,
        strength: f32,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let r = radius.max(0.5);
        let str = strength.clamp(0.0, 1.0);
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "smudge store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "smudge flatten")
                .with_context("detail", e.to_string())
        })?;
        let w = self.width as usize;
        let dx = x1 - x0;
        let dy = y1 - y0;
        let len = (dx * dx + dy * dy).sqrt().max(1e-3);
        let steps = (len / (r * 0.35).max(0.5)).ceil() as i32;
        let steps = steps.clamp(1, 64);
        let r_i = r.ceil() as i32;
        for s in 0..=steps {
            let t = s as f32 / steps as f32;
            let cx = x0 + dx * t;
            let cy = y0 + dy * t;
            // Sample "finger" colour at previous point.
            let fx = (cx - dx / steps as f32).round() as i32;
            let fy = (cy - dy / steps as f32).round() as i32;
            let mut finger = [0u8; 4];
            if fx >= 0 && fy >= 0 && fx < self.width && fy < self.height {
                let fi = (fy as usize * w + fx as usize) * 4;
                finger.copy_from_slice(&buf[fi..fi + 4]);
            }
            let cxi = cx.round() as i32;
            let cyi = cy.round() as i32;
            for oy in -r_i..=r_i {
                for ox in -r_i..=r_i {
                    let dist = ((ox * ox + oy * oy) as f32).sqrt();
                    if dist > r {
                        continue;
                    }
                    let m = (1.0 - dist / r) * str;
                    let px = cxi + ox;
                    let py = cyi + oy;
                    if px < 0 || py < 0 || px >= self.width || py >= self.height {
                        continue;
                    }
                    let i = (py as usize * w + px as usize) * 4;
                    for c in 0..4 {
                        let d = f32::from(buf[i + c]);
                        let s = f32::from(finger[c]);
                        buf[i + c] = (d * (1.0 - m) + s * m).round().clamp(0.0, 255.0) as u8;
                    }
                }
            }
        }
        self.reload_layer_rgba(id, &buf)?;
        Ok(())
    }

    /// Dodge (lighten) or burn (darken) under selection / full layer.
    pub fn dodge_burn(
        &mut self,
        id: LayerId,
        burn: bool,
        amount: f32,
    ) -> PsyResult<()> {
        self.ensure_layer(id, false)?;
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "dodge store")
        })?;
        let mut buf = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "dodge flatten")
                .with_context("detail", e.to_string())
        })?;
        let amt = amount.clamp(0.0, 1.0);
        let mask = self.selection.as_ref();
        let n = (self.width as usize) * (self.height as usize);
        for i in 0..n {
            let cov = mask.map(|m| m.get(i).copied().unwrap_or(0)).unwrap_or(255);
            if cov == 0 {
                continue;
            }
            let t = f32::from(cov) / 255.0 * amt;
            let o = i * 4;
            for c in 0..3 {
                let v = f32::from(buf[o + c]) / 255.0;
                let nv = if burn {
                    v * (1.0 - t * 0.5)
                } else {
                    v + (1.0 - v) * t * 0.5
                };
                buf[o + c] = (nv.clamp(0.0, 1.0) * 255.0).round() as u8;
            }
        }
        self.reload_layer_rgba(id, &buf)?;
        Ok(())
    }

    fn flatten_one(&mut self, id: LayerId) -> PsyResult<Vec<u8>> {
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::InvalidDocument, "layer store missing")
        })?;
        flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "flatten_one failed")
                .with_context("detail", e.to_string())
        })
    }

    /// Full-resolution layer export for multi-layer PSD write (**P2-32 / P4-01**).
    ///
    /// Returns `(left, top, width, height, rgba)` where `rgba` is straight RGBA8
    /// of size `width*height*4`. When `tight` is true and the layer has content,
    /// the buffer is cropped to the non-zero alpha AABB. Layer styles are baked;
    /// opacity is not (read via [`Self::layer_opacity`]).
    pub fn export_layer_rgba(
        &mut self,
        id: LayerId,
        tight: bool,
    ) -> PsyResult<(i32, i32, i32, i32, Vec<u8>)> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "LayerRgba: missing layer",
            ));
        }
        let style = self.styles.get(&id).cloned();
        let pattern_bind = style.as_ref().and_then(|st| self.pattern_bind_for(st));
        let (left, top, width, height, mut rgba) = if tight {
            match self.layer_content_bounds(id)? {
                None => (0, 0, 0, 0, Vec::new()),
                Some(bounds) => {
                    let store = self.stores.get_mut(&id).ok_or_else(|| {
                        PsyError::new(PsyErrorCode::Internal, "LayerRgba store")
                    })?;
                    let bytes = flatten_store_roi(store, bounds).map_err(|e| {
                        PsyError::new(PsyErrorCode::Internal, "LayerRgba tight flatten")
                            .with_context("detail", e.to_string())
                    })?;
                    (bounds.x, bounds.y, bounds.width, bounds.height, bytes)
                }
            }
        } else {
            let full = self.flatten_one(id)?;
            (0, 0, self.width, self.height, full)
        };
        if width > 0 && height > 0 {
            if let Some(ref st) = style {
                let w = u32::try_from(width).unwrap_or(0);
                let h = u32::try_from(height).unwrap_or(0);
                apply_layer_style_rgba8_with_pattern(
                    &mut rgba,
                    w,
                    h,
                    st,
                    self.global_light,
                    StylePatternBind {
                        rgba: pattern_bind.as_ref().map(|(b, _, _)| b.as_slice()),
                        width: pattern_bind.as_ref().map(|(_, pw, _)| *pw).unwrap_or(0),
                        height: pattern_bind.as_ref().map(|(_, _, ph)| *ph).unwrap_or(0),
                    },
                );
            }
        }
        Ok((left, top, width, height, rgba))
    }

    /// Resolve Pattern Overlay bitmap from the paint-host pattern table.
    fn pattern_bind_for(&self, st: &LayerStyle) -> Option<(Vec<u8>, u32, u32)> {
        let po = st.pattern_overlay.as_ref()?;
        if !po.common.enabled {
            return None;
        }
        let def = self.patterns.get(&po.pattern_id).or_else(|| {
            // Fallback: last defined when style still has placeholder id.
            self.patterns.patterns.last()
        })?;
        let rgba = def.rgba.as_ref()?;
        if def.width == 0 || def.height == 0 {
            return None;
        }
        Some((rgba.clone(), def.width, def.height))
    }

    fn reload_layer_rgba(&mut self, id: LayerId, rgba: &[u8]) -> PsyResult<()> {
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        let clip = self.layer_clipping(id);
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, rgba)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        self.set_layer_clipping(id, clip);
        Ok(())
    }

    /// Merge `upper` into the layer immediately below it (bottom-first order).
    pub fn merge_down(&mut self, upper: LayerId) -> PsyResult<()> {
        let i = self.order.iter().position(|x| *x == upper).ok_or_else(|| {
            PsyError::new(PsyErrorCode::InvalidDocument, "MergeDown: layer missing")
        })?;
        if i == 0 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "MergeDown: nothing below",
            ));
        }
        let lower = self.order[i - 1];
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        // Flatten only lower then composite upper over it with upper's blend/opacity.
        let mut base = {
            let store = self.stores.get_mut(&lower).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "merge lower store")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "merge lower flatten")
                    .with_context("detail", e.to_string())
            })?
        };
        let upper_rgba = {
            let store = self.stores.get_mut(&upper).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "merge upper store")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "merge upper flatten")
                    .with_context("detail", e.to_string())
            })?
        };
        let op = self.layer_opacity(upper);
        let bl = self.layer_blend(upper);
        composite_layer_over_rgba8(&upper_rgba, &mut base, op, bl);
        let lop = self.layer_opacity(lower);
        let lbl = self.layer_blend(lower);
        let lvis = self.layer_visible(lower);
        let lclip = self.layer_clipping(lower);
        self.remove_layer(upper);
        self.stores.remove(&lower);
        self.order.retain(|x| *x != lower);
        self.ensure_layer(lower, false)?;
        self.load_layer_rgba(lower, 0, 0, self.width, self.height, &base)?;
        self.set_layer_blend_params(lower, Some(lop), Some(lbl));
        self.set_layer_visible(lower, lvis);
        self.set_layer_clipping(lower, lclip);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Composite all visible layers into `dest` (must already exist or is created empty),
    /// then remove every other paint layer.
    pub fn flatten_visible_to(&mut self, dest: LayerId) -> PsyResult<()> {
        let flat = self.flatten_rgba(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        })?;
        let keep: Vec<LayerId> = self.order.clone();
        for id in keep {
            if id != dest {
                self.remove_layer(id);
            }
        }
        self.ensure_layer(dest, false)?;
        self.load_layer_rgba(dest, 0, 0, self.width, self.height, &flat)?;
        self.set_layer_blend_params(dest, Some(255), Some(BlendMode::NORMAL));
        self.set_layer_visible(dest, true);
        self.set_layer_clipping(dest, false);
        self.styles.remove(&dest);
        // Clear display LUT so flatten result is not double-inverted on present.
        self.display_lut = None;
        self.invert_active = false;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Apply a Liquify warp mesh to a paint layer (**P6-16** / actions play).
    ///
    /// Exports full-canvas RGBA8, samples through [`crate::filters::sample_warped_rgba8`],
    /// and reloads. Identity meshes are a no-op. F32 paint host residual: export is
    /// always RGBA8 present path.
    pub fn apply_liquify_mesh(
        &mut self,
        id: LayerId,
        mesh: &crate::filters::WarpMesh,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ApplyLiquifyMesh: layer store missing",
            ));
        }
        if mesh.cols < 2 || mesh.rows < 2 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ApplyLiquifyMesh: mesh needs at least 2×2",
            ));
        }
        let n = (mesh.cols as usize).saturating_mul(mesh.rows as usize);
        if mesh.dx.len() < n || mesh.dy.len() < n {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ApplyLiquifyMesh: mesh dx/dy length mismatch",
            ));
        }
        let identity = mesh.dx.iter().all(|v| *v == 0.0) && mesh.dy.iter().all(|v| *v == 0.0);
        if identity {
            return Ok(());
        }
        let (_l, _t, w, h, src) = self.export_layer_rgba(id, false)?;
        if w < 1 || h < 1 {
            return Ok(());
        }
        let mut dst = vec![0u8; src.len()];
        crate::filters::sample_warped_rgba8(
            &src,
            &mut dst,
            u32::try_from(w).unwrap_or(0),
            u32::try_from(h).unwrap_or(0),
            mesh,
        );
        self.reload_layer_rgba(id, &dst)?;
        self.last_dirty = Some(DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        });
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Destructive filter on one layer's full canvas bounds (**P2-13 / P3-20**).
    pub fn apply_filter(
        &mut self,
        id: LayerId,
        filter: &str,
        param: f32,
    ) -> PsyResult<()> {
        self.apply_filter_ex(id, filter, param, None)
    }

    /// Same as [`Self::apply_filter`] with optional JSON extras (e.g. `.cube` text).
    pub fn apply_filter_ex(
        &mut self,
        id: LayerId,
        filter: &str,
        param: f32,
        extra_json: Option<&str>,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ApplyPaintFilter: layer store missing",
            ));
        }
        let kernel = match filter.trim().to_ascii_lowercase().as_str() {
            "gaussianblur" | "gaussian_blur" | "gaussian" => KernelId::GaussianBlur,
            "boxblur" | "box_blur" | "box" => KernelId::BoxBlur,
            "addnoise" | "add_noise" | "noise" => KernelId::AddNoise,
            "unsharpmask" | "unsharp_mask" | "unsharp" => KernelId::UnsharpMask,
            "highpass" | "high_pass" => KernelId::HighPass,
            "motionblur" | "motion_blur" | "motion" => KernelId::MotionBlur,
            "median" => KernelId::Median,
            "emboss" => KernelId::Emboss,
            "findedges" | "find_edges" | "edges" => KernelId::FindEdges,
            "solarize" => KernelId::Solarize,
            "maximum" | "max" => KernelId::Maximum,
            "minimum" | "min" => KernelId::Minimum,
            "offset" => KernelId::Offset,
            "mosaic" => KernelId::Mosaic,
            "clouds" => KernelId::Clouds,
            "reducenoise" | "reduce_noise" => KernelId::ReduceNoise,
            "equalize" | "equalise" => KernelId::Equalize,
            "photofilter" | "photo_filter" | "photo" => KernelId::PhotoFilter,
            "gradientmap" | "gradient_map" => KernelId::GradientMap,
            "blackandwhite" | "black_and_white" | "b&w" | "bw" => KernelId::BlackAndWhite,
            "vibrance" => KernelId::Vibrance,
            "huesaturation" | "hue_saturation" | "hue" => KernelId::HueSaturation,
            "posterize" => KernelId::Posterize,
            "threshold" => KernelId::Threshold,
            "invert" => KernelId::Invert,
            "channelmixer" | "channel_mixer" | "mixer" => KernelId::ChannelMixer,
            "surfaceblur" | "surface_blur" | "surface" => KernelId::SurfaceBlur,
            "radialblur" | "radial_blur" | "radial" => KernelId::RadialBlur,
            "dustandscratches" | "dust_and_scratches" | "dust" => KernelId::DustAndScratches,
            "custom" | "customfilter" | "custom_filter" => KernelId::Custom,
            "autotone" | "auto_tone" | "tone" => KernelId::AutoTone,
            "autocontrast" | "auto_contrast" | "contrast" => KernelId::AutoContrast,
            "autocolor" | "auto_color" | "color" => KernelId::AutoColor,
            "smartsharpen" | "smart_sharpen" | "smart" => KernelId::SmartSharpen,
            "shadowshighlights" | "shadows_highlights" | "shadows" => {
                KernelId::ShadowsHighlights
            }
            "replacecolor" | "replace_color" | "replace" => KernelId::ReplaceColor,
            "colorlookup" | "color_lookup" | "lookup" | "lut" => KernelId::ColorLookup,
            "selectivecolor" | "selective_color" | "selective" => KernelId::SelectiveColor,
            "brightnesscontrast" | "brightness_contrast" | "brightness" => {
                KernelId::BrightnessContrast
            }
            "levels" => KernelId::Levels,
            "curves" => KernelId::Curves,
            "exposure" => KernelId::Exposure,
            "hdrtoning" | "hdr_toning" | "hdr" => KernelId::HdrToning,
            "colorbalance" | "color_balance" | "colourbalance" | "colour_balance" => {
                KernelId::ColorBalance
            }
            // P6-17 Blur Gallery (exact kernels via blur_gallery / path stand-in).
            "fieldblur" | "field_blur" | "field" => KernelId::FieldBlur,
            "irisblur" | "iris_blur" | "iris" => KernelId::IrisBlur,
            "tiltshift" | "tilt_shift" | "tilt" => KernelId::TiltShift,
            "spinblur" | "spin_blur" | "spin" => KernelId::SpinBlur,
            "pathblur" | "path_blur" | "path" => KernelId::PathBlur,
            other => {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    format!("unknown paint filter: {other}"),
                ));
            }
        };
        let params = match kernel {
            KernelId::AddNoise => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "amount": param.clamp(0.0, 1.0), "seed": 1 })
                    }
                } else {
                    serde_json::json!({ "amount": param.clamp(0.0, 1.0), "seed": 1 })
                }
            }
            KernelId::UnsharpMask => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "radius": param.max(0.0), "amount": 0.6 })
                    }
                } else {
                    serde_json::json!({ "radius": param.max(0.0), "amount": 0.6 })
                }
            }
            KernelId::MotionBlur => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "length": param.max(1.0), "angle": 0.0 })
                    }
                } else {
                    serde_json::json!({ "length": param.max(1.0), "angle": 0.0 })
                }
            }
            KernelId::Offset => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        let d = param.round() as i32;
                        serde_json::json!({ "dx": d, "dy": d })
                    }
                } else {
                    let d = param.round() as i32;
                    serde_json::json!({ "dx": d, "dy": d })
                }
            }
            KernelId::GradientMap => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "black": [0, 0, 40],
                            "white": [255, 220, 180]
                        })
                    }
                } else {
                    serde_json::json!({
                        "black": [0, 0, 40],
                        "white": [255, 220, 180]
                    })
                }
            }
            KernelId::Mosaic => serde_json::json!({ "cellSize": param.max(2.0) }),
            KernelId::Clouds => serde_json::json!({ "seed": 1 }),
            KernelId::PhotoFilter => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "density": param.clamp(1.0, 100.0),
                            "r": 236, "g": 138, "b": 0,
                            "preserveLuminosity": true
                        })
                    }
                } else {
                    serde_json::json!({
                        "density": param.clamp(1.0, 100.0),
                        "r": 236, "g": 138, "b": 0,
                        "preserveLuminosity": true
                    })
                }
            }
            KernelId::Vibrance => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        let a = param.clamp(-100.0, 100.0);
                        serde_json::json!({ "vibrance": a, "saturation": a * 0.5 })
                    }
                } else {
                    let a = param.clamp(-100.0, 100.0);
                    serde_json::json!({ "vibrance": a, "saturation": a * 0.5 })
                }
            }
            KernelId::HueSaturation => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "hue": param.clamp(-180.0, 180.0),
                            "saturation": 0.0,
                            "lightness": 0.0
                        })
                    }
                } else {
                    serde_json::json!({
                        "hue": param.clamp(-180.0, 180.0),
                        "saturation": 0.0,
                        "lightness": 0.0
                    })
                }
            }
            KernelId::Posterize => {
                serde_json::json!({ "levels": param.round().clamp(2.0, 256.0) })
            }
            KernelId::Threshold => {
                serde_json::json!({ "level": param.round().clamp(0.0, 255.0) })
            }
            KernelId::SurfaceBlur => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "radius": param.max(0.0), "threshold": 15.0 })
                    }
                } else {
                    serde_json::json!({ "radius": param.max(0.0), "threshold": 15.0 })
                }
            }
            KernelId::RadialBlur => {
                serde_json::json!({ "amount": param.max(1.0) })
            }
            KernelId::Custom => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        // Identity 3×3 — adversarial: should not change opaque solid.
                        serde_json::json!({
                            "k0": 0.0, "k1": 0.0, "k2": 0.0,
                            "k3": 0.0, "k4": 1.0, "k5": 0.0,
                            "k6": 0.0, "k7": 0.0, "k8": 0.0,
                            "scale": 1.0, "offset": 0.0
                        })
                    }
                } else {
                    serde_json::json!({
                        "k0": 0.0, "k1": 0.0, "k2": 0.0,
                        "k3": 0.0, "k4": 1.0, "k5": 0.0,
                        "k6": 0.0, "k7": 0.0, "k8": 0.0,
                        "scale": 1.0, "offset": 0.0
                    })
                }
            }
            KernelId::SmartSharpen => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "radius": param.max(0.0),
                            "amount": 0.9,
                            "threshold": 6.0
                        })
                    }
                } else {
                    serde_json::json!({
                        "radius": param.max(0.0),
                        "amount": 0.9,
                        "threshold": 6.0
                    })
                }
            }
            KernelId::ShadowsHighlights => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        let a = param.clamp(0.0, 100.0);
                        serde_json::json!({ "shadows": a, "highlights": a * 0.7 })
                    }
                } else {
                    let a = param.clamp(0.0, 100.0);
                    serde_json::json!({ "shadows": a, "highlights": a * 0.7 })
                }
            }
            KernelId::ReplaceColor => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "targetR": 255, "targetG": 0, "targetB": 0,
                            "repR": 0, "repG": 255, "repB": 0,
                            "fuzziness": param.max(10.0)
                        })
                    }
                } else {
                    // Default: replace pure red-ish with green (demo-friendly).
                    serde_json::json!({
                        "targetR": 255, "targetG": 0, "targetB": 0,
                        "repR": 0, "repG": 255, "repB": 0,
                        "fuzziness": param.max(10.0)
                    })
                }
            }
            KernelId::ColorLookup => {
                // Optional extra: `{ "cubeText": "..." }` or `{ "lut": "warm" }`.
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        if v.get("cubeText").and_then(|x| x.as_str()).is_some()
                            || v.get("lut").and_then(|x| x.as_str()).is_some()
                        {
                            v
                        } else {
                            serde_json::json!({ "lut": "warm" })
                        }
                    } else {
                        // Treat bare non-JSON as cube text body.
                        serde_json::json!({ "cubeText": raw })
                    }
                } else {
                    let _ = param;
                    serde_json::json!({ "lut": "warm" })
                }
            }
            KernelId::SelectiveColor => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "cyan": param.clamp(-100.0, 100.0),
                            "magenta": 0.0,
                            "yellow": 0.0,
                            "black": 0.0
                        })
                    }
                } else {
                    serde_json::json!({
                        "cyan": param.clamp(-100.0, 100.0),
                        "magenta": 0.0,
                        "yellow": 0.0,
                        "black": 0.0
                    })
                }
            }
            KernelId::BrightnessContrast => {
                // Single param: brightness; optional extra_json can override both.
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "brightness": param, "contrast": 0.0 })
                    }
                } else {
                    serde_json::json!({ "brightness": param, "contrast": 0.0 })
                }
            }
            KernelId::Levels => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "black": 0.0, "white": 1.0, "gamma": param.max(0.1) })
                    }
                } else {
                    serde_json::json!({
                        "black": 0.0,
                        "white": 1.0,
                        "gamma": param.clamp(0.1, 10.0)
                    })
                }
            }
            KernelId::Curves => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "master": (0..256).map(|i| i as f64 / 255.0).collect::<Vec<_>>() })
                    }
                } else {
                    serde_json::json!({ "master": (0..256).map(|i| i as f64 / 255.0).collect::<Vec<_>>() })
                }
            }
            KernelId::Exposure => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "exposure": param, "offset": 0.0, "gamma": 1.0 })
                    }
                } else {
                    serde_json::json!({ "exposure": param, "offset": 0.0, "gamma": 1.0 })
                }
            }
            KernelId::HdrToning => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({ "exposure": param, "method": "reinhard" })
                    }
                } else {
                    serde_json::json!({ "exposure": param, "method": "reinhard" })
                }
            }
            KernelId::ColorBalance => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "midtones": [param.clamp(-100.0, 100.0), 0.0, 0.0],
                            "shadows": [0.0, 0.0, 0.0],
                            "highlights": [0.0, 0.0, 0.0]
                        })
                    }
                } else {
                    serde_json::json!({
                        "midtones": [param.clamp(-100.0, 100.0), 0.0, 0.0],
                        "shadows": [0.0, 0.0, 0.0],
                        "highlights": [0.0, 0.0, 0.0]
                    })
                }
            }
            KernelId::BlackAndWhite => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "red": 0.299, "green": 0.587, "blue": 0.114
                        })
                    }
                } else {
                    serde_json::json!({
                        "red": 0.299, "green": 0.587, "blue": 0.114
                    })
                }
            }
            KernelId::ChannelMixer => {
                if let Some(raw) = extra_json {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
                        v
                    } else {
                        serde_json::json!({
                            "red": 40.0, "green": 40.0, "blue": 20.0,
                            "constant": 0.0, "monochrome": true
                        })
                    }
                } else {
                    serde_json::json!({
                        "red": 40.0, "green": 40.0, "blue": 20.0,
                        "constant": 0.0, "monochrome": true
                    })
                }
            }
            _ => serde_json::json!({ "radius": param.max(0.0) }),
        };
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let store = self.stores.get_mut(&id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::Internal, "store missing after contains_key")
        })?;
        let src = flatten_store_roi(store, roi).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "flatten for filter failed")
                .with_context("detail", e.to_string())
        })?;
        // Capture pre-filter for Edit ▸ Fade.
        self.fade_base = Some((id, src.clone()));
        let w = u32::try_from(self.width).unwrap_or(0);
        let h = u32::try_from(self.height).unwrap_or(0);
        let mut dst = vec![0u8; src.len()];
        apply_filter_rgba8(kernel, &params, w, h, &src, &mut dst).map_err(|e| {
            PsyError::new(PsyErrorCode::Internal, "filter kernel failed").with_context("detail", e)
        })?;
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        // Drop present tiles then reload filtered buffer (sparse outside).
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &dst)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Define a paint-host pattern from straight RGBA8 (**P3-30**).
    pub fn define_pattern_rgba(
        &mut self,
        pattern_id: &str,
        name: &str,
        width: u32,
        height: u32,
        rgba: &[u8],
    ) -> PsyResult<()> {
        if width == 0 || height == 0 || width > 512 || height > 512 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "DefinePattern: size must be 1..=512",
            ));
        }
        let need = (width as usize).saturating_mul(height as usize).saturating_mul(4);
        if rgba.len() < need {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "DefinePattern: rgba buffer short",
            ));
        }
        use crate::document::{PatternDef, PatternId};
        self.patterns.define(PatternDef {
            id: PatternId {
                id: pattern_id.to_string(),
                name: name.to_string(),
            },
            width,
            height,
            tiles: None,
            rgba: Some(rgba[..need].to_vec()),
            bounds: DocRect {
                x: 0,
                y: 0,
                width: width as i32,
                height: height as i32,
            },
        });
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Fill a layer rect by tiling a defined pattern (**P3-30**).
    pub fn fill_layer_pattern(
        &mut self,
        id: LayerId,
        pattern_id: &str,
        x: i32,
        y: i32,
        width: i32,
        height: i32,
    ) -> PsyResult<()> {
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "FillPattern: missing layer",
            ));
        }
        let def = self.patterns.get(pattern_id).cloned().ok_or_else(|| {
            PsyError::new(
                PsyErrorCode::InvalidDocument,
                format!("FillPattern: unknown pattern {pattern_id}"),
            )
        })?;
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "FillPattern: empty rect",
            ));
        }
        // Capture fade base (full canvas of layer).
        let roi_full = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        if let Some(store) = self.stores.get_mut(&id) {
            if let Ok(src) = flatten_store_roi(store, roi_full) {
                self.fade_base = Some((id, src));
            }
        }
        let mut buf = vec![0u8; (width as usize) * (height as usize) * 4];
        for py in 0..height {
            for px in 0..width {
                let c = crate::document::sample_pattern_rgba(
                    &def,
                    px as f32,
                    py as f32,
                    1.0,
                );
                let o = ((py * width + px) * 4) as usize;
                buf[o] = c[0];
                buf[o + 1] = c[1];
                buf[o + 2] = c[2];
                buf[o + 3] = c[3];
            }
        }
        self.load_layer_rgba(id, x, y, width, height, &buf)?;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Edit ▸ Fade: blend current layer with pre-op snapshot (**opacity** 0..=100).
    ///
    /// `amount` 100 = keep current (post-filter); 0 = restore pre-op.
    pub fn fade_last_op(&mut self, amount: f32) -> PsyResult<()> {
        let Some((id, base)) = self.fade_base.clone() else {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "Fade: no prior filter/fill to fade",
            ));
        };
        if !self.stores.contains_key(&id) {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "Fade: layer missing",
            ));
        }
        let t = (amount / 100.0).clamp(0.0, 1.0);
        let roi = DocRect {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        };
        let cur = {
            let store = self.stores.get_mut(&id).ok_or_else(|| {
                PsyError::new(PsyErrorCode::Internal, "fade store")
            })?;
            flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "fade flatten")
                    .with_context("detail", e.to_string())
            })?
        };
        if cur.len() != base.len() {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "Fade: size mismatch",
            ));
        }
        let mut out = vec![0u8; cur.len()];
        for i in 0..cur.len() {
            let a = f32::from(base[i]);
            let b = f32::from(cur[i]);
            out[i] = (a + (b - a) * t).round().clamp(0.0, 255.0) as u8;
        }
        let op = self.layer_opacity(id);
        let bl = self.layer_blend(id);
        let vis = self.layer_visible(id);
        self.stores.remove(&id);
        self.order.retain(|x| *x != id);
        self.ensure_layer(id, false)?;
        self.load_layer_rgba(id, 0, 0, self.width, self.height, &out)?;
        self.set_layer_blend_params(id, Some(op), Some(bl));
        self.set_layer_visible(id, vis);
        // Consumed — second Fade needs a new op.
        self.fade_base = None;
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Flatten all layers bottom-first into ROI RGBA8.
    ///
    /// Uses opacity + PSD blend modes via [`composite_layer_over_rgba8`].
    /// **Clip-to-base:** consecutive `clipping` layers mask alpha to the last
    /// non-clipping layer's shape (Photoshop clipping group approximation).
    pub fn flatten_rgba(&mut self, roi: DocRect) -> PsyResult<Vec<u8>> {
        let ids: Vec<LayerId> = self.order.clone();
        let n = if roi.width > 0 && roi.height > 0 {
            (roi.width as usize) * (roi.height as usize) * 4
        } else {
            0
        };
        let pixels = n / 4;
        let mut dst = vec![0u8; n];
        let w = u32::try_from(roi.width.max(0)).unwrap_or(0);
        let h = u32::try_from(roi.height.max(0)).unwrap_or(0);
        // Alpha of the current clip base (last non-clipping layer, opacity applied).
        let mut clip_base_a: Option<Vec<u8>> = None;
        for id in ids {
            if !self.layer_visible(id) {
                continue;
            }
            let opacity = self.layer_opacity(id);
            let fill_op = self.layer_fill_opacity(id);
            let blend = self.layer_blend(id);
            let is_clip = self.layer_clipping(id);
            let style = self.styles.get(&id).cloned();
            // Resolve pattern bitmap *before* mutably borrowing the tile store.
            let pattern_bind = style.as_ref().and_then(|st| self.pattern_bind_for(st));
            let Some(store) = self.stores.get_mut(&id) else {
                continue;
            };
            let mut flat = flatten_store_roi(store, roi).map_err(|e| {
                PsyError::new(PsyErrorCode::Internal, "flatten_store_roi failed")
                    .with_context("detail", e.to_string())
            })?;
            if flat.len() < n {
                continue;
            }
            // Exit #3: skip fully transparent ROIs when no style can expand coverage.
            // (Drop shadow / glow may paint outside leaf alpha — never skip those.)
            if style.is_none() {
                let mut any_alpha = false;
                for i in 0..pixels {
                    if flat[i * 4 + 3] != 0 {
                        any_alpha = true;
                        break;
                    }
                }
                if !any_alpha {
                    continue;
                }
            }
            // Fill opacity scales **layer pixels only**, before styles expand effects
            // (`05` §12.2 — fill does not scale Drop Shadow / Outer Glow / etc.).
            if fill_op < 255 {
                let fo = f32::from(fill_op) / 255.0;
                for i in 0..pixels {
                    let o = i * 4 + 3;
                    flat[o] = (f32::from(flat[o]) * fo).round().clamp(0.0, 255.0) as u8;
                }
            }
            // P3-07: styles on the leaf before compositing into the stack.
            // Pattern Overlay resolves from paint-host PatternStore (**P3-30**).
            if let Some(ref st) = style {
                apply_layer_style_rgba8_with_pattern(
                    &mut flat,
                    w,
                    h,
                    st,
                    self.global_light,
                    StylePatternBind {
                        rgba: pattern_bind.as_ref().map(|(b, _, _)| b.as_slice()),
                        width: pattern_bind.as_ref().map(|(_, pw, _)| *pw).unwrap_or(0),
                        height: pattern_bind.as_ref().map(|(_, _, ph)| *ph).unwrap_or(0),
                    },
                );
            }
            // User layer mask (PSD −2): multiplies leaf alpha after styles.
            // Density scales strength; feather averages a small neighbourhood.
            if let Some(mask) = self.layer_masks.get(&id) {
                let mw = self.width as usize;
                let mh = self.height as usize;
                if mask.len() >= mw * mh {
                    let meta = self.layer_mask_meta.get(&id).copied().unwrap_or_default();
                    let dens = u16::from(meta.density);
                    let fr = meta.feather.round().clamp(0.0, 16.0) as i32;
                    let rw = roi.width.max(1) as usize;
                    for i in 0..pixels {
                        let dx = roi.x + (i % rw) as i32;
                        let dy = roi.y + (i / rw) as i32;
                        if dx < 0 || dy < 0 || dx >= self.width || dy >= self.height {
                            continue;
                        }
                        let m = if fr <= 0 {
                            mask[dy as usize * mw + dx as usize]
                        } else {
                            // Box average in ±fr (mask edge softener).
                            let mut sum = 0u32;
                            let mut cnt = 0u32;
                            for oy in -fr..=fr {
                                for ox in -fr..=fr {
                                    let sx = dx + ox;
                                    let sy = dy + oy;
                                    if sx < 0 || sy < 0 || sx >= self.width || sy >= self.height {
                                        continue;
                                    }
                                    sum += u32::from(mask[sy as usize * mw + sx as usize]);
                                    cnt += 1;
                                }
                            }
                            sum.checked_div(cnt).map_or(255u8, |v| v as u8)
                        };
                        let m = ((u16::from(m) * dens) / 255) as u8;
                        let o = i * 4 + 3;
                        flat[o] = ((u16::from(flat[o]) * u16::from(m)) / 255) as u8;
                    }
                }
                let _ = mh;
            }
            // Layer opacity scales everything including styles (after fill).
            if opacity < 255 {
                let op = f32::from(opacity) / 255.0;
                for i in 0..pixels {
                    let o = i * 4 + 3;
                    flat[o] = (f32::from(flat[o]) * op).round().clamp(0.0, 255.0) as u8;
                }
            }
            if is_clip {
                if let Some(ref base) = clip_base_a {
                    for i in 0..pixels {
                        let o = i * 4 + 3;
                        let ba = base.get(i).copied().unwrap_or(0);
                        flat[o] = ((u16::from(flat[o]) * u16::from(ba)) / 255) as u8;
                    }
                }
                // No base yet → nothing to clip to; layer contributes nothing.
                else {
                    continue;
                }
            }
            // Opacity already folded into alpha — pass 255 so blend path does not double-apply.
            // Spine A2: F32 working depth blends in linear light (P6-10).
            let linear = matches!(self.working_depth, BitDepth::F32);
            crate::composite::composite_layer_over_rgba8_ex(&flat, &mut dst, 255, blend, linear);
            if !is_clip {
                let mut a = vec![0u8; pixels];
                for i in 0..pixels {
                    a[i] = flat[i * 4 + 3];
                }
                clip_base_a = Some(a);
            }
        }
        if let Some(lut) = &self.display_lut {
            lut.apply_rgba8(&mut dst);
        }
        Ok(dst)
    }
}

/// Average opaque RGBA over an odd sample box centred on (sx,sy) — Magic Wand seed.
fn average_seed_rgba(
    buf: &[u8],
    w: usize,
    h: usize,
    sx: i32,
    sy: i32,
    sample_size: u8,
) -> (u8, u8, u8, u8) {
    let size = match sample_size {
        3 | 5 | 11 | 31 | 51 | 101 => sample_size as i32,
        _ => 1,
    };
    if size <= 1 || w == 0 || h == 0 {
        let i = (sy as usize).min(h.saturating_sub(1)) * w + (sx as usize).min(w.saturating_sub(1));
        let o = i * 4;
        if o + 3 < buf.len() {
            return (buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
        }
        return (0, 0, 0, 0);
    }
    let half = size / 2;
    let mut r = 0u32;
    let mut g = 0u32;
    let mut b = 0u32;
    let mut a = 0u32;
    let mut n = 0u32;
    for dy in -half..=half {
        for dx in -half..=half {
            let x = sx + dx;
            let y = sy + dy;
            if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
                continue;
            }
            let o = ((y as usize) * w + (x as usize)) * 4;
            if o + 3 >= buf.len() {
                continue;
            }
            let aa = buf[o + 3];
            if aa == 0 {
                continue;
            }
            r += u32::from(buf[o]);
            g += u32::from(buf[o + 1]);
            b += u32::from(buf[o + 2]);
            a += u32::from(aa);
            n += 1;
        }
    }
    if n == 0 {
        let i = (sy as usize).min(h.saturating_sub(1)) * w + (sx as usize).min(w.saturating_sub(1));
        let o = i * 4;
        if o + 3 < buf.len() {
            return (buf[o], buf[o + 1], buf[o + 2], buf[o + 3]);
        }
        return (0, 0, 0, 0);
    }
    (
        (r / n) as u8,
        (g / n) as u8,
        (b / n) as u8,
        (a / n) as u8,
    )
}

fn mode_is_new(mode: &str) -> bool {
    matches!(
        mode.trim().to_ascii_lowercase().as_str(),
        "" | "new" | "replace"
    )
}

fn parse_combine_mode(mode: &str) -> crate::select::CombineMode {
    match mode.trim().to_ascii_lowercase().as_str() {
        "add" | "union" => crate::select::CombineMode::Add,
        "subtract" | "sub" => crate::select::CombineMode::Subtract,
        "intersect" | "and" => crate::select::CombineMode::Intersect,
        "exclude" | "xor" => crate::select::CombineMode::Exclude,
        _ => crate::select::CombineMode::New,
    }
}

fn flip_rgba8(w: i32, h: i32, src: &[u8], horizontal: bool, vertical: bool) -> Vec<u8> {
    let wu = w as usize;
    let hu = h as usize;
    let mut out = vec![0u8; wu * hu * 4];
    for y in 0..hu {
        for x in 0..wu {
            let sx = if horizontal { wu - 1 - x } else { x };
            let sy = if vertical { hu - 1 - y } else { y };
            let si = (sy * wu + sx) * 4;
            let di = (y * wu + x) * 4;
            out[di..di + 4].copy_from_slice(&src[si..si + 4]);
        }
    }
    out
}

fn flip_a8(w: i32, h: i32, src: &[u8], horizontal: bool, vertical: bool) -> Vec<u8> {
    let wu = w as usize;
    let hu = h as usize;
    let mut out = vec![0u8; wu * hu];
    for y in 0..hu {
        for x in 0..wu {
            let sx = if horizontal { wu - 1 - x } else { x };
            let sy = if vertical { hu - 1 - y } else { y };
            out[y * wu + x] = src[sy * wu + sx];
        }
    }
    out
}

fn rotate90_cw_rgba8(w: i32, h: i32, src: &[u8]) -> Vec<u8> {
    // (x,y) → (h-1-y, x) in new (h × w) canvas.
    let wu = w as usize;
    let hu = h as usize;
    let nw = hu;
    let nh = wu;
    let mut out = vec![0u8; nw * nh * 4];
    for y in 0..hu {
        for x in 0..wu {
            let nx = hu - 1 - y;
            let ny = x;
            let si = (y * wu + x) * 4;
            let di = (ny * nw + nx) * 4;
            out[di..di + 4].copy_from_slice(&src[si..si + 4]);
        }
    }
    out
}

fn rotate90_cw_a8(w: i32, h: i32, src: &[u8]) -> Vec<u8> {
    let wu = w as usize;
    let hu = h as usize;
    let nw = hu;
    let nh = wu;
    let mut out = vec![0u8; nw * nh];
    for y in 0..hu {
        for x in 0..wu {
            let nx = hu - 1 - y;
            let ny = x;
            out[ny * nw + nx] = src[y * wu + x];
        }
    }
    out
}

/// Bilinear sample of straight RGBA8 (Free Transform quality).
fn sample_rgba_bilinear(src: &[u8], w: usize, h: usize, x: f32, y: f32) -> [u8; 4] {
    if w == 0 || h == 0 || src.len() < w * h * 4 {
        return [0, 0, 0, 0];
    }
    let x = x.clamp(0.0, (w - 1) as f32);
    let y = y.clamp(0.0, (h - 1) as f32);
    let x0 = x.floor() as usize;
    let y0 = y.floor() as usize;
    let x1 = (x0 + 1).min(w - 1);
    let y1 = (y0 + 1).min(h - 1);
    let fx = x - x0 as f32;
    let fy = y - y0 as f32;
    let idx = |xx: usize, yy: usize| (yy * w + xx) * 4;
    let mut out = [0u8; 4];
    for c in 0..4 {
        let v00 = f32::from(src[idx(x0, y0) + c]);
        let v10 = f32::from(src[idx(x1, y0) + c]);
        let v01 = f32::from(src[idx(x0, y1) + c]);
        let v11 = f32::from(src[idx(x1, y1) + c]);
        let v0 = v00 * (1.0 - fx) + v10 * fx;
        let v1 = v01 * (1.0 - fx) + v11 * fx;
        out[c] = (v0 * (1.0 - fy) + v1 * fy).round().clamp(0.0, 255.0) as u8;
    }
    out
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
            erase: false,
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
    fn convert_working_depth_u8_u16_roundtrip_paint() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(77);
        w.ensure_layer(layer, false).unwrap();
        let brush = BrushSpec {
            diameter_px: 8.0,
            hardness: 1.0,
            spacing: 0.25,
            flow: 1.0,
            color: [0, 200, 0, 255],
            erase: false,
        };
        w.begin_stroke(layer, brush, 3).unwrap();
        w.stroke_samples(&[16.0, 16.0, 1.0, 0.0, 0.0, 0.0])
            .unwrap();
        w.end_stroke().unwrap();
        let before = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        assert_eq!(w.working_depth(), BitDepth::U8);
        w.convert_working_depth(BitDepth::U16).unwrap();
        assert_eq!(w.working_depth(), BitDepth::U16);
        // Paint still works at U16 (stamp expands colour).
        w.begin_stroke(
            layer,
            BrushSpec {
                diameter_px: 6.0,
                hardness: 1.0,
                spacing: 0.25,
                flow: 1.0,
                color: [0, 0, 255, 255],
                erase: false,
            },
            4,
        )
        .unwrap();
        w.stroke_samples(&[20.0, 20.0, 1.0, 0.0, 0.0, 0.0])
            .unwrap();
        w.end_stroke().unwrap();
        let mid = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        // Present path still RGBA8.
        assert_eq!(mid.len(), 32 * 32 * 4);
        w.convert_working_depth(BitDepth::U8).unwrap();
        assert_eq!(w.working_depth(), BitDepth::U8);
        let after = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        // Green dab from U8 epoch should still be present after round-trip.
        let i = ((16 * 32 + 16) * 4) as usize;
        assert!(
            after[i + 1] > 100,
            "green channel after U8 round-trip",
        );
        // F32 interactive paint host round-trip.
        w.convert_working_depth(BitDepth::F32).unwrap();
        assert_eq!(w.working_depth(), BitDepth::F32);
        w.begin_stroke(
            layer,
            BrushSpec {
                diameter_px: 6.0,
                hardness: 1.0,
                spacing: 0.25,
                flow: 1.0,
                color: [255, 0, 0, 255],
                erase: false,
            },
            5,
        )
        .unwrap();
        w.stroke_samples(&[8.0, 8.0, 1.0, 0.0, 0.0, 0.0])
            .unwrap();
        w.end_stroke().unwrap();
        let f32_flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let j = ((8 * 32 + 8) * 4) as usize;
        assert_eq!(f32_flat[j], 255, "F32 stamp red at centre");
        w.convert_working_depth(BitDepth::U8).unwrap();
        assert_eq!(w.working_depth(), BitDepth::U8);
        assert!(
            after[i + 1] > 100 || before[i + 1] > 100,
            "green ink survived depth convert {:?}",
            &after[i..i + 4]
        );
    }

    #[test]
    fn fill_layer_solid_covers_canvas() {
        let mut w = PaintWorkspace::new(32, 16, 64).unwrap();
        let layer = lid(50);
        w.fill_layer_solid(layer, 10, 20, 30, 255).unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 16,
            })
            .unwrap();
        assert_eq!(rgba[0], 10);
        assert_eq!(rgba[1], 20);
        assert_eq!(rgba[2], 30);
        assert_eq!(rgba[3], 255);
        let last = ((32 * 16 - 1) * 4) as usize;
        assert_eq!(rgba[last], 10);
        assert_eq!(rgba[last + 3], 255);
    }

    #[test]
    fn quick_select_subtract_carves_region() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let layer = lid(90);
        w.ensure_layer(layer, true).unwrap();
        // Solid black canvas — expand matches everything.
        let mut patch = vec![0u8; 16 * 16 * 4];
        for px in patch.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 16, 16, &patch).unwrap();
        w.set_selection_rect(0, 0, 16, 16, "new").unwrap();
        assert!(w.has_selection());
        // Subtract with high fuzz expands to full black → carves entire selection.
        w.quick_select(layer, 8, 8, 50.0, 4, "subtract", false).unwrap();
        assert!(
            !w.has_selection(),
            "subtract of full similar region should empty selection"
        );
    }

    #[test]
    fn average_seed_rgba_box_mean() {
        // 3×1: red, green, blue — centre sample size 3 averages all.
        let mut buf = vec![0u8; 3 * 1 * 4];
        buf[0] = 255;
        buf[3] = 255;
        buf[5] = 255;
        buf[7] = 255;
        buf[10] = 255;
        buf[11] = 255;
        let (r, g, b, a) = average_seed_rgba(&buf, 3, 1, 1, 0, 3);
        assert_eq!(r, 85); // 255/3
        assert_eq!(g, 85);
        assert_eq!(b, 85);
        assert_eq!(a, 255);
    }

    #[test]
    fn magic_wand_sample_all_layers_uses_composite() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let bottom = lid(100);
        let top = lid(101);
        w.ensure_layer(bottom, true).unwrap();
        // Red bottom layer.
        let mut red = vec![0u8; 8 * 8 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(bottom, 0, 0, 8, 8, &red).unwrap();
        // Transparent top (active) — single-layer wand would miss red.
        w.ensure_layer(top, false).unwrap();
        // Sample all: match red from composite while selection is document-level.
        w.magic_wand(top, 2, 2, 30, true, "new", true, false, 1).unwrap();
        assert!(
            w.has_selection(),
            "sample-all wand should select composite red"
        );
    }

    #[test]
    fn quick_select_add_grows_selection() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let layer = lid(91);
        w.ensure_layer(layer, true).unwrap();
        let mut patch = vec![0u8; 16 * 16 * 4];
        for px in patch.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 16, 16, &patch).unwrap();
        w.set_selection_rect(0, 0, 2, 2, "new").unwrap();
        w.quick_select(layer, 1, 1, 50.0, 2, "add", false).unwrap();
        let b = w.selection_bounds().unwrap();
        assert!(
            b.width >= 2 && b.height >= 2,
            "add/grow should keep or expand selection, got {:?}",
            b
        );
    }

    #[test]
    fn selection_combine_add_unions_rects() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        w.set_selection_rect(0, 0, 4, 4, "new").unwrap();
        w.set_selection_rect(2, 2, 4, 4, "add").unwrap();
        let b = w.selection_bounds().unwrap();
        // Union of [0,0,4,4] and [2,2,4,4] → [0,0,6,6]
        assert_eq!(b.x, 0);
        assert_eq!(b.y, 0);
        assert_eq!(b.width, 6);
        assert_eq!(b.height, 6);
    }

    #[test]
    fn selection_combine_subtract_carves() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        w.set_selection_rect(0, 0, 8, 8, "new").unwrap();
        w.set_selection_rect(0, 0, 8, 8, "subtract").unwrap();
        assert!(!w.has_selection());
    }

    #[test]
    fn flood_fill_replaces_connected_region() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let layer = lid(51);
        // White canvas with a black L-shape seed region.
        w.ensure_layer(layer, true).unwrap();
        let mut patch = vec![0u8; 2 * 2 * 4];
        for px in patch.chunks_exact_mut(4) {
            px[0] = 0;
            px[1] = 0;
            px[2] = 0;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 2, 2, 2, 2, &patch).unwrap();
        w.flood_fill(layer, 2, 2, 255, 0, 0, 255, 0, true, false, 1).unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // Seed pixel turned red.
        let i = ((2 * 8 + 2) * 4) as usize;
        assert_eq!(rgba[i], 255);
        assert_eq!(rgba[i + 1], 0);
        // Unrelated white corner stays white.
        assert_eq!(rgba[0], 255);
        assert_eq!(rgba[1], 255);
        assert_eq!(rgba[2], 255);
    }

    #[test]
    fn duplicate_layer_copies_pixels() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let src = lid(52);
        let dst = lid(53);
        w.fill_layer_solid(src, 1, 2, 3, 255).unwrap();
        w.duplicate_layer(src, dst).unwrap();
        assert!(w.layer_order().contains(&dst));
        let (tw, th, bytes) = w.layer_thumb(dst, 8).unwrap();
        assert!(tw >= 1 && th >= 1);
        assert_eq!(bytes[0], 1);
        assert_eq!(bytes[1], 2);
        assert_eq!(bytes[2], 3);
        assert_eq!(bytes[3], 255);
    }

    #[test]
    fn layer_thumb_downscales() {
        let mut w = PaintWorkspace::new(64, 32, 64).unwrap();
        let layer = lid(54);
        w.fill_layer_solid(layer, 0, 128, 255, 255).unwrap();
        let (tw, th, bytes) = w.layer_thumb(layer, 16).unwrap();
        assert_eq!(tw, 16);
        assert_eq!(th, 8);
        assert_eq!(bytes.len(), (tw * th * 4) as usize);
        assert_eq!(bytes[0], 0);
        assert_eq!(bytes[1], 128);
        assert_eq!(bytes[2], 255);
    }

    #[test]
    fn crop_to_rect_resizes_canvas() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(55);
        w.fill_layer_solid(layer, 200, 100, 50, 255).unwrap();
        w.crop_to_rect(8, 8, 16, 12).unwrap();
        assert_eq!(w.width(), 16);
        assert_eq!(w.height(), 12);
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 12,
            })
            .unwrap();
        assert_eq!(rgba[0], 200);
        assert_eq!(rgba[1], 100);
        assert_eq!(rgba[2], 50);
    }

    #[test]
    fn magic_wand_selects_and_masked_fill() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let layer = lid(60);
        w.ensure_layer(layer, true).unwrap();
        let mut patch = vec![0u8; 2 * 2 * 4];
        for px in patch.chunks_exact_mut(4) {
            px[0] = 10;
            px[1] = 20;
            px[2] = 30;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 2, 2, 2, 2, &patch).unwrap();
        w.magic_wand(layer, 2, 2, 0, true, "new", false, false, 1).unwrap();
        assert!(w.has_selection());
        w.fill_layer_masked(layer, 255, 0, 0, 255).unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        let i = ((2 * 8 + 2) * 4) as usize;
        assert_eq!(rgba[i], 255);
        // White corner outside selection stays white.
        assert_eq!(rgba[0], 255);
        assert_eq!(rgba[1], 255);
    }

    #[test]
    fn merge_down_composites_and_removes_upper() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let low = lid(61);
        let up = lid(62);
        w.fill_layer_solid(low, 255, 255, 255, 255).unwrap();
        w.ensure_layer(up, false).unwrap();
        let mut red = vec![0u8; 4 * 4 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(up, 0, 0, 4, 4, &red).unwrap();
        w.merge_down(up).unwrap();
        assert!(!w.layer_order().contains(&up));
        assert!(w.layer_order().contains(&low));
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert_eq!(rgba[0], 255);
        assert_eq!(rgba[1], 0);
    }

    #[test]
    fn emboss_filter_runs() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let layer = lid(63);
        w.fill_layer_solid(layer, 128, 128, 128, 255).unwrap();
        w.apply_filter(layer, "emboss", 1.0).unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert_eq!(rgba.len(), 16 * 16 * 4);
    }

    #[test]
    fn flip_and_rotate_preserve_pixel_count() {
        let mut w = PaintWorkspace::new(8, 4, 64).unwrap();
        let layer = lid(70);
        w.fill_layer_solid(layer, 1, 2, 3, 255).unwrap();
        w.flip(true, false).unwrap();
        assert_eq!(w.width(), 8);
        assert_eq!(w.height(), 4);
        w.rotate_90(1).unwrap();
        assert_eq!(w.width(), 4);
        assert_eq!(w.height(), 8);
    }

    #[test]
    fn feather_softens_selection_mask() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        w.set_selection_rect(4, 4, 8, 8, "new").unwrap();
        w.modify_selection("feather", 2.0).unwrap();
        let b = w.selection_bounds().unwrap();
        assert!(b.width >= 8);
    }

    #[test]
    fn gradient_fill_runs() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let layer = lid(71);
        w.apply_gradient(
            layer,
            0.0,
            0.0,
            16.0,
            0.0,
            [0, 0, 0, 255],
            [255, 255, 255, 255],
            false,
        )
        .unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert!(rgba[0] < rgba[15 * 4]);
    }

    #[test]
    fn selection_contour_has_edges() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        w.set_selection_rect(4, 4, 6, 6, "new").unwrap();
        let (flat, warn) = w.selection_contour();
        assert!(!warn);
        assert!(flat.len() >= 8);
        assert_eq!(flat.len() % 4, 0);
    }

    #[test]
    fn clone_stamp_copies_patch() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(80);
        w.ensure_layer(layer, true).unwrap();
        let mut red = vec![0u8; 4 * 4 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 2, 2, 4, 4, &red).unwrap();
        w.clone_stamp_dab(layer, 20.0, 20.0, 4.0, 4.0, 3.0, 1.0, 1.0, false)
            .unwrap();
        let rgba = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let i = ((20 * 32 + 20) * 4) as usize;
        assert!(rgba[i] > 100);
    }

    #[test]
    fn smudge_segment_runs() {
        let mut w = PaintWorkspace::new(16, 16, 64).unwrap();
        let layer = lid(81);
        w.fill_layer_solid(layer, 100, 100, 100, 255).unwrap();
        w.smudge_segment(layer, 2.0, 2.0, 10.0, 10.0, 3.0, 0.5)
            .unwrap();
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
            erase: false,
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

    #[test]
    fn load_layer_source_over_skips_transparent() {
        let mut w = PaintWorkspace::new(8, 8, 8).unwrap();
        let layer = lid(90);
        w.ensure_layer(layer, false).unwrap();
        // Opaque red 2×2
        let mut red = vec![0u8; 2 * 2 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 2, 2, &red).unwrap();
        // Stamp with transparent + green opaque: transparent must not wipe red
        let mut stamp = vec![0u8; 2 * 2 * 4];
        // pixel 0 transparent, pixel 1 green opaque
        stamp[4] = 0;
        stamp[5] = 255;
        stamp[6] = 0;
        stamp[7] = 255;
        w.load_layer_rgba_ex(layer, 0, 0, 2, 2, &stamp, true)
            .unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 2,
                height: 1,
            })
            .unwrap();
        // First pixel still red (underlay survived)
        assert_eq!(flat[0], 255);
        assert_eq!(flat[3], 255);
        // Second pixel green
        assert_eq!(flat[5], 255);
        assert_eq!(flat[4], 0);
    }

    #[test]
    fn load_layer_rgba_places_pixels() {
        let mut w = PaintWorkspace::new(64, 64, 64).unwrap();
        let layer = lid(5);
        // 2×2 red block at (10,10)
        let mut rgba = vec![0u8; 2 * 2 * 4];
        for i in 0..4 {
            rgba[i * 4] = 255;
            rgba[i * 4 + 3] = 255;
        }
        w.load_layer_rgba(layer, 10, 10, 2, 2, &rgba).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            })
            .unwrap();
        let i = ((10 * 64 + 10) * 4) as usize;
        assert_eq!(flat[i], 255);
        assert_eq!(flat[i + 3], 255);
        // outside stays transparent
        assert_eq!(flat[0 + 3], 0);
    }

    #[test]
    fn fill_opacity_scales_pixels_before_layer_opacity() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(7);
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for i in 0..(16 * 16) {
            rgba[i * 4] = 255;
            rgba[i * 4 + 3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        // Fill 50%, layer opacity 100% → alpha ~128
        w.set_layer_blend_params_full(layer, Some(255), Some(128), None);
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert!((flat[3] as i32 - 128).abs() <= 1, "fill alone a={}", flat[3]);
        // Fill 50% × opacity 50% → ~64
        w.set_layer_blend_params_full(layer, Some(128), Some(128), None);
        let flat2 = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert!(
            (flat2[3] as i32 - 64).abs() <= 2,
            "fill×op a={}",
            flat2[3]
        );
        assert_eq!(w.layer_fill_opacity(layer), 128);
    }

    #[test]
    fn export_layer_rgba_tight_and_full() {
        let mut w = PaintWorkspace::new(32, 32, 32).unwrap();
        let layer = lid(55);
        let mut rgba = vec![0u8; 4 * 4 * 4];
        for i in 0..16 {
            rgba[i * 4] = 200;
            rgba[i * 4 + 1] = 10;
            rgba[i * 4 + 2] = 20;
            rgba[i * 4 + 3] = 255;
        }
        w.load_layer_rgba(layer, 4, 6, 4, 4, &rgba).unwrap();
        w.set_layer_blend_params(layer, Some(180), Some(BlendMode::MULTIPLY));
        w.set_layer_visible(layer, true);
        w.set_layer_clipping(layer, false);

        let (l, t, bw, bh, tight) = w.export_layer_rgba(layer, true).unwrap();
        assert_eq!((l, t, bw, bh), (4, 6, 4, 4));
        assert_eq!(tight.len(), 4 * 4 * 4);
        assert_eq!(tight[0], 200);
        assert_eq!(w.layer_opacity(layer), 180);
        assert_eq!(w.layer_blend(layer), BlendMode::MULTIPLY);

        let (l2, t2, fw, fh, full) = w.export_layer_rgba(layer, false).unwrap();
        assert_eq!((l2, t2, fw, fh), (0, 0, 32, 32));
        assert_eq!(full.len(), 32 * 32 * 4);
        let i = ((6 * 32 + 4) * 4) as usize;
        assert_eq!(full[i], 200);
        assert_eq!(full[3], 0); // outside transparent
    }

    #[test]
    fn load_rejects_wrong_len() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(6);
        assert!(w.load_layer_rgba(layer, 0, 0, 2, 2, &[0u8; 4]).is_err());
    }

    #[test]
    fn reset_clears_layers() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(7);
        w.ensure_layer(layer, true).unwrap();
        w.reset(16, 16).unwrap();
        assert_eq!(w.width(), 16);
        assert_eq!(w.height(), 16);
        // old layer gone — begin must recreate
        w.begin_stroke(layer, BrushSpec::default(), 0).unwrap();
        w.end_stroke().unwrap();
    }

    #[test]
    fn remove_layer_drops_store() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let a = lid(8);
        let b = lid(9);
        w.ensure_layer(a, true).unwrap();
        w.ensure_layer(b, false).unwrap();
        w.remove_layer(a);
        // b still paint-able
        w.begin_stroke(b, BrushSpec::default(), 0).unwrap();
        w.end_stroke().unwrap();
    }

    #[test]
    fn display_invert_lut_flips_white() {
        use crate::filters::build_lut;
        use crate::document::AdjustmentParams;
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(11);
        w.ensure_layer(layer, true).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        assert_eq!(flat[0], 255); // white bg
        w.set_display_lut(Some(build_lut(&AdjustmentParams::Invert)));
        let inv = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        assert_eq!(inv[0], 0);
        assert_eq!(inv[3], 255);
    }

    #[test]
    fn hidden_layer_skipped_on_flatten() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(12);
        w.ensure_layer(layer, true).unwrap();
        let shown = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(shown[0], 255);
        w.set_layer_visible(layer, false);
        assert!(!w.layer_visible(layer));
        let hidden = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // No visible layers → fully transparent ROI.
        assert_eq!(hidden[3], 0);
    }

    #[test]
    fn drop_shadow_preset_darkens_outside_opaque_blob() {
        // White bg + black square; drop shadow should darken some exterior pixels.
        let mut w = PaintWorkspace::new(64, 64, 64).unwrap();
        let bg = lid(20);
        let fg = lid(21);
        w.ensure_layer(bg, true).unwrap();
        // Manual load: 16×16 opaque black at (16,16)
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(fg, 16, 16, 16, 16, &rgba).unwrap();
        w.set_layer_style_preset(fg, "dropShadow", true).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            })
            .unwrap();
        // Sample a pixel below the blob where shadow should land (angle ~120°, distance 5).
        let sx = 20;
        let sy = 36;
        let o = (sy * 64 + sx) * 4;
        // Not pure white (255) if shadow contributed.
        assert!(
            flat[o] < 250 || flat[o + 1] < 250 || flat[o + 2] < 250,
            "expected drop shadow darkening near blob, got RGB {} {} {}",
            flat[o],
            flat[o + 1],
            flat[o + 2]
        );
    }

    #[test]
    fn style_presets_accept_extended_effect_names() {
        let mut w = PaintWorkspace::new(32, 32, 32).unwrap();
        let id = lid(30);
        w.ensure_layer(id, false).unwrap();
        for name in [
            "innerShadow",
            "innerGlow",
            "gradientOverlay",
            "satin",
            "colorOverlay",
            "stroke",
            "outerGlow",
            "patternOverlay",
        ] {
            w.set_layer_style_preset(id, name, true)
                .unwrap_or_else(|e| panic!("preset {name}: {e}"));
        }
        w.set_layer_style_preset(id, "none", false).unwrap();
        w.set_layer_style_preset(id, "notARealEffect", true)
            .expect_err("unknown effect must fail");
    }

    #[test]
    fn drop_shadow_is_visible_in_flatten_rgba() {
        // Reproducer for the "Layer Style applies but nothing visible changes" bug.
        // A drop shadow set on a layer with a small opaque square must produce
        // non-zero alpha pixels in the flattened composite outside the square.
        let w = 32i32;
        let h = 32i32;
        let mut ws = PaintWorkspace::new(w, h, 32).unwrap();
        let id = lid(777);
        ws.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; (w * h * 4) as usize];
        for y in 10..18 {
            for x in 10..18 {
                let o = ((y * w + x) * 4) as usize;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        ws.load_layer_rgba(id, 0, 0, w, h, &rgba).unwrap();
        ws.set_layer_style_preset_params(
            id,
            "dropShadow",
            true,
            Some(5.0),
            Some(5.0),
            Some(255),
            Some([0, 0, 0]),
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let flat = ws
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: w,
                height: h,
            })
            .unwrap();
        // Outside the square (down-right of it) should have shadow alpha now.
        let mut any_outside_shadow = false;
        for y in 18..30i32 {
            for x in 18..30i32 {
                let o = ((y * w + x) * 4) as usize;
                if flat[o + 3] > 0 {
                    any_outside_shadow = true;
                    break;
                }
            }
            if any_outside_shadow {
                break;
            }
        }
        assert!(
            any_outside_shadow,
            "drop shadow should produce non-zero alpha outside the opaque square",
        );
    }

    #[test]
    fn style_preset_params_override_distance_size_opacity() {
        let mut w = PaintWorkspace::new(32, 32, 32).unwrap();
        let id = lid(31);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset_params(
            id,
            "dropShadow",
            true,
            Some(12.0),
            Some(8.0),
            Some(100),
            Some([10, 20, 30]),
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let st = w.styles.get(&id).expect("style set");
        let ds = st.drop_shadow.first().expect("drop shadow");
        assert!((ds.distance - 12.0).abs() < 1e-3);
        assert!((ds.size - 8.0).abs() < 1e-3);
        assert_eq!(ds.common.opacity, 100);
        assert_eq!(ds.color, [10, 20, 30]);
    }

    #[test]
    fn style_preset_params_override_spread_choke_noise_angle() {
        let mut w = PaintWorkspace::new(32, 32, 32).unwrap();
        let id = lid(3101);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset_params(
            id,
            "dropShadow",
            true,
            Some(8.0),
            Some(6.0),
            Some(200),
            None,
            false,
            None,
            Some(40.0), // spread
            None,
            Some(15.0), // noise
            Some(90.0), // angle
            Some(false), // local light
        )
        .unwrap();
        let ds = w
            .styles
            .get(&id)
            .and_then(|s| s.drop_shadow.first())
            .expect("ds");
        assert!((ds.spread - 40.0).abs() < 1e-3);
        assert!((ds.noise - 15.0).abs() < 1e-3);
        assert!((ds.angle_deg - 90.0).abs() < 1e-3);
        assert!(!ds.use_global_light);
        w.set_layer_style_preset_params(
            id,
            "innerShadow",
            true,
            Some(4.0),
            Some(3.0),
            None,
            None,
            false,
            None,
            None,
            Some(55.0), // choke
            None,
            None,
            None,
        )
        .unwrap();
        let ish = w
            .styles
            .get(&id)
            .and_then(|s| s.inner_shadow.first())
            .expect("inner");
        assert!((ish.choke - 55.0).abs() < 1e-3);
    }

    #[test]
    fn style_merge_stacks_effects() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(33);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset_params(id, "dropShadow", true, None, None, None, None, false, None, None, None, None, None, None)
            .unwrap();
        w.set_layer_style_preset_params(id, "stroke", true, None, Some(2.0), None, None, true, None, None, None, None, None, None)
            .unwrap();
        let st = w.styles.get(&id).expect("style");
        assert!(!st.drop_shadow.is_empty());
        assert!(!st.stroke.is_empty());
    }

    #[test]
    fn transform_layer_to_rect_resamples() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(35);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 4 * 4 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[2] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 4, 4, 4, 4, &rgba).unwrap();
        w.transform_layer_to_rect(id, 8, 8, 8, 8).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        // Dest corner should have blue
        let o = (8 * 32 + 8) * 4;
        assert_eq!(flat[o + 2], 255);
        assert_eq!(flat[o + 3], 255);
    }

    #[test]
    fn layer_content_bounds_tight() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(36);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 3 * 2 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(id, 5, 7, 3, 2, &rgba).unwrap();
        let b = w.layer_content_bounds(id).unwrap().expect("bounds");
        assert_eq!(b.x, 5);
        assert_eq!(b.y, 7);
        assert_eq!(b.width, 3);
        assert_eq!(b.height, 2);
    }

    #[test]
    fn transform_layer_affine_rotation_preserves_alpha() {
        let mut w = PaintWorkspace::new(48, 48, 16).unwrap();
        let id = lid(37);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 10, 10, 8, 8, &rgba).unwrap();
        w.transform_layer_affine(id, 16, 16, 12, 12, 45.0).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 48,
                height: 48,
            })
            .unwrap();
        // Centre of dest should have some opacity after 45° rotate
        let o = (22 * 48 + 22) * 4;
        assert!(flat[o + 3] > 0, "expected content near centre after rotate");
    }

    #[test]
    fn spot_heal_dab_reduces_outlier() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(39);
        w.ensure_layer(id, false).unwrap();
        // Flat green field with a red speck.
        let mut rgba = vec![0u8; 32 * 32 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[1] = 180;
            px[3] = 255;
        }
        let o = (16 * 32 + 16) * 4;
        rgba[o] = 255;
        rgba[o + 1] = 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = 255;
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.spot_heal_dab(id, 16.0, 16.0, 4.0, false, 5).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        // Speck should move toward green (G higher, R lower than pure red).
        assert!(flat[o + 1] > 50, "G after heal {:?}", &flat[o..o + 4]);
        assert!(flat[o] < 200, "R after heal {:?}", &flat[o..o + 4]);
    }

    #[test]
    fn smart_placement_survives_reeval() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(47);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        // 4×4 red block at (4,4)
        for y in 4..8 {
            for x in 4..8 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 220;
                rgba[o + 3] = 255;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.snapshot_smart_source(id).unwrap();
        let p0 = w.smart_placement(id).expect("placement");
        assert_eq!(p0.x, 4);
        assert_eq!(p0.y, 4);
        // Move placement
        w.set_smart_placement(id, 16, 16, 8, 8, 0.0).unwrap();
        w.reeval_smart_filters(id, &[]).unwrap();
        let b = w.layer_content_bounds(id).unwrap().expect("bounds");
        // Content should land near new placement
        assert!(
            (b.x - 16).abs() <= 2 && (b.y - 16).abs() <= 2,
            "bounds after place {:?}",
            b
        );
        // Source still has original at 4,4 when restored without place... 
        // has_smart_source remains
        assert!(w.has_smart_source(id));
    }

    #[test]
    fn smart_filter_mask_blends_source() {
        let mut w = PaintWorkspace::new(8, 8, 8).unwrap();
        let id = lid(46);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 8, 8, &rgba).unwrap();
        w.snapshot_smart_source(id).unwrap();
        // Left half selected as mask
        w.set_selection_rect(0, 0, 4, 8, "new").unwrap();
        w.set_smart_filter_mask_from_selection(id).unwrap();
        assert!(w.has_smart_filter_mask(id));
        // Re-eval with invert-ish filter: photoFilter or equalize
        w.reeval_smart_filters(id, &[("equalize".into(), 1.0)])
            .unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // Right half (mask 0) should stay near source red
        let right = (0 * 8 + 6) * 4;
        assert!(
            flat[right] > 150,
            "unmasked side should keep source {:?}",
            &flat[right..right + 4]
        );
    }

    #[test]
    fn smart_source_snapshot_restore_roundtrip() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(43);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 16, 16, &rgba).unwrap();
        w.snapshot_smart_source(id).unwrap();
        assert!(w.has_smart_source(id));
        // Mutate live tiles
        w.apply_filter(id, "gaussianBlur", 2.0).unwrap();
        // Restore original
        w.restore_smart_source(id).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert_eq!(flat[0], 200);
        assert_eq!(flat[3], 255);
        // Re-eval one filter from source
        w.reeval_smart_filters(id, &[("gaussianBlur".into(), 1.0)])
            .unwrap();
        w.clear_smart_source(id);
        assert!(!w.has_smart_source(id));
    }

    #[test]
    fn duplicate_copies_smart_source() {
        let mut w = PaintWorkspace::new(8, 8, 8).unwrap();
        let a = lid(44);
        let b = lid(45);
        w.ensure_layer(a, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[1] = 180;
            px[3] = 255;
        }
        w.load_layer_rgba(a, 0, 0, 8, 8, &rgba).unwrap();
        w.snapshot_smart_source(a).unwrap();
        w.duplicate_layer(a, b).unwrap();
        assert!(w.has_smart_source(b));
        w.clear_smart_source(a);
        assert!(!w.has_smart_source(a));
        assert!(w.has_smart_source(b));
    }

    #[test]
    fn patch_selection_copies_offset_block() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(42);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        // Source green square at (2,2) 6×6; dest area starts empty-ish gray.
        for y in 0..32 {
            for x in 0..32 {
                let o = (y * 32 + x) * 4;
                rgba[o + 3] = 255;
                rgba[o] = 30;
                rgba[o + 1] = 30;
                rgba[o + 2] = 30;
            }
        }
        for y in 2..8 {
            for x in 2..8 {
                let o = (y * 32 + x) * 4;
                rgba[o + 1] = 220;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.set_selection_rect(12, 12, 6, 6, "new").unwrap();
        // Source is selection origin + (-10,-10) → (2,2)
        w.patch_selection(id, -10, -10, 0, false, false, false, 5, false, false, "")
            .unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let o = (12 * 32 + 12) * 4;
        assert!(flat[o + 1] > 150, "patched green into dest {:?}", &flat[o..o + 4]);
    }

    #[test]
    fn patch_selection_destination_mode_writes_outside_sel() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(46);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 20;
            px[1] = 20;
            px[2] = 20;
            px[3] = 255;
        }
        // Magenta source at selection (2,2) 4×4
        for y in 2..6 {
            for x in 2..6 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 220;
                rgba[o + 1] = 0;
                rgba[o + 2] = 220;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.set_selection_rect(2, 2, 4, 4, "new").unwrap();
        // Destination: place source at (2+12, 2+8) = (14,10)
        w.patch_selection(id, 12, 8, 0, false, false, true, 5, false, false, "")
            .unwrap();
        let (_l, _t, _ew, _eh, flat) = w.export_layer_rgba(id, false).unwrap();
        let o = (10 * 32 + 14) * 4;
        assert!(
            flat[o] > 150 && flat[o + 2] > 150,
            "destination mode should place magenta at drag dest {:?}",
            &flat[o..o + 4]
        );
    }

    #[test]
    fn patch_selection_heal_applies_mean_bias() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(43);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        // Dest is bright gray; source green square is darker green.
        for y in 0..32 {
            for x in 0..32 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 200;
                rgba[o + 1] = 200;
                rgba[o + 2] = 200;
                rgba[o + 3] = 255;
            }
        }
        for y in 2..8 {
            for x in 2..8 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 20;
                rgba[o + 1] = 80;
                rgba[o + 2] = 20;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.set_selection_rect(12, 12, 6, 6, "new").unwrap();
        w.patch_selection(id, -10, -10, 0, true, false, false, 5, false, false, "")
            .unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let o = (12 * 32 + 12) * 4;
        // Mean bias lifts dark green toward dest lighting — G should not stay at 80.
        assert!(
            flat[o + 1] > 120,
            "heal bias should lift patched green {:?}",
            &flat[o..o + 4]
        );
    }

    #[test]
    fn patch_selection_sample_all_reads_other_layer() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let bottom = lid(44);
        let top = lid(45);
        w.ensure_layer(bottom, false).unwrap();
        w.ensure_layer(top, false).unwrap();
        // Bottom carries a bright green square at (2,2); top is fully transparent so
        // flatten composite shows bottom green (sample-all source) while dest writes top.
        let mut bottom_rgba = vec![0u8; 32 * 32 * 4];
        for y in 0..32 {
            for x in 0..32 {
                let o = (y * 32 + x) * 4;
                bottom_rgba[o + 3] = 255;
                bottom_rgba[o] = 10;
                bottom_rgba[o + 1] = 10;
                bottom_rgba[o + 2] = 10;
            }
        }
        for y in 2..8 {
            for x in 2..8 {
                let o = (y * 32 + x) * 4;
                bottom_rgba[o] = 0;
                bottom_rgba[o + 1] = 240;
                bottom_rgba[o + 2] = 0;
            }
        }
        let top_rgba = vec![0u8; 32 * 32 * 4]; // transparent
        w.load_layer_rgba(bottom, 0, 0, 32, 32, &bottom_rgba)
            .unwrap();
        w.load_layer_rgba(top, 0, 0, 32, 32, &top_rgba).unwrap();
        w.set_selection_rect(12, 12, 6, 6, "new").unwrap();
        // Without sample-all, source would be transparent top → no green write.
        w.patch_selection(top, -10, -10, 0, false, true, false, 5, false, false, "")
            .unwrap();
        let (_l, _t, ew, _eh, store) = w.export_layer_rgba(top, false).unwrap();
        assert_eq!(ew, 32);
        let o = (12 * 32 + 12) * 4;
        assert!(
            store[o + 1] > 150,
            "sample-all patch should pull green from composite {:?}",
            &store[o..o + 4]
        );
    }

    #[test]
    fn heal_dab_runs_and_dirties() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(40);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 90;
            px[1] = 90;
            px[2] = 90;
            px[3] = 255;
        }
        // Distinct source and dest patches so Poisson-lite has something to blend.
        for y in 4..12 {
            for x in 4..12 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 10;
                rgba[o + 1] = 200;
                rgba[o + 2] = 10;
            }
        }
        for y in 18..26 {
            for x in 18..26 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 200;
                rgba[o + 1] = 10;
                rgba[o + 2] = 10;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        let rev0 = w.revision();
        w.heal_dab(id, 22.0, 22.0, 8.0, 8.0, 4.0, false, 5, false, "")
            .unwrap();
        assert!(w.revision() > rev0);
        assert!(w.last_dirty.is_some());
        // Kernel coverage asserted in paint::heal unit tests; session path must not error.
    }

    #[test]
    fn heal_dab_pattern_source_uses_defined_pattern() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(99);
        w.ensure_layer(id, false).unwrap();
        // Dest dark.
        let mut rgba = vec![0u8; 32 * 32 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        // 2×1 pattern: green | blue
        let tile = [0u8, 200, 0, 255, 0u8, 0, 200, 255];
        w.define_pattern_rgba("hp", "g-b", 2, 1, &tile).unwrap();
        // Source at (0,0) samples pattern; dest at (16,16).
        w.heal_dab(id, 16.0, 16.0, 0.0, 0.0, 4.0, false, 5, true, "hp")
            .unwrap();
        let (_l, _t, _ew, _eh, flat) = w.export_layer_rgba(id, false).unwrap();
        let o = (16 * 32 + 16) * 4;
        // Should have pulled green or blue channel energy from pattern.
        assert!(
            flat[o + 1] > 50 || flat[o + 2] > 50,
            "pattern heal should tint dest {:?}",
            &flat[o..o + 4]
        );
    }

    #[test]
    fn patch_transparent_skips_empty_source_alpha() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(100);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 80;
            px[1] = 80;
            px[2] = 80;
            px[3] = 255;
        }
        // Source square at (1,1) 4×4: left half red opaque, right half transparent.
        for y in 1..5 {
            for x in 1..3 {
                let o = (y * 16 + x) * 4;
                rgba[o] = 220;
                rgba[o + 1] = 0;
                rgba[o + 2] = 0;
                rgba[o + 3] = 255;
            }
        }
        w.load_layer_rgba(id, 0, 0, 16, 16, &rgba).unwrap();
        w.set_selection_rect(8, 8, 4, 4, "new").unwrap();
        // Source origin = (1,1) → off = (1-8, 1-8) = (-7,-7)
        w.patch_selection(id, -7, -7, 0, false, false, false, 5, true, false, "")
            .unwrap();
        let (_l, _t, _ew, _eh, flat) = w.export_layer_rgba(id, false).unwrap();
        let red = (8 * 16 + 8) * 4;
        let kept = (8 * 16 + 10) * 4; // maps to transparent source half
        assert!(flat[red] > 150, "opaque source half copies");
        assert_eq!(flat[kept], 80, "transparent source half skipped");
    }

    #[test]
    fn red_eye_dab_reduces_red_dominance() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(41);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 240;
            px[1] = 20;
            px[2] = 20;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 16, 16, &rgba).unwrap();
        w.red_eye_dab(id, 8.0, 8.0, 4.0, 1.0).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        let o = (8 * 16 + 8) * 4;
        assert!(flat[o] < 240, "R should drop {:?}", &flat[o..o + 4]);
    }

    #[test]
    fn sample_rgba_bilinear_midpoint_averages() {
        // 2×2: red | green / blue | white — center should blend.
        let src = [
            255, 0, 0, 255, // (0,0)
            0, 255, 0, 255, // (1,0)
            0, 0, 255, 255, // (0,1)
            255, 255, 255, 255, // (1,1)
        ];
        let m = sample_rgba_bilinear(&src, 2, 2, 0.5, 0.5);
        // Each channel average of four corners: R=(255+0+0+255)/4=127.5→128
        assert!((m[0] as i32 - 128).abs() <= 1, "R={:?}", m);
        assert!((m[1] as i32 - 128).abs() <= 1, "G={:?}", m);
        assert!((m[2] as i32 - 128).abs() <= 1, "B={:?}", m);
        assert_eq!(m[3], 255);
        // Exact texel
        let c = sample_rgba_bilinear(&src, 2, 2, 0.0, 0.0);
        assert_eq!(c, [255, 0, 0, 255]);
    }

    #[test]
    fn transform_layer_bilinear_upscale_softens_edge() {
        // 2×2 solid → 8×8: bilinear should produce intermediate alpha at boundary.
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(38);
        w.ensure_layer(id, false).unwrap();
        let rgba = vec![0u8, 0, 180, 255, 0, 0, 180, 255, 0, 0, 180, 255, 0, 0, 180, 255];
        w.load_layer_rgba(id, 2, 2, 2, 2, &rgba).unwrap();
        w.transform_layer_to_rect(id, 0, 0, 8, 8).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        // Interior sample should keep blue
        let o = (4 * 16 + 4) * 4;
        assert!(flat[o + 2] > 100, "expected blue in upscaled interior");
        assert!(flat[o + 3] > 200, "expected opaque interior");
    }

    #[test]
    fn translate_layer_shifts_opaque_blob() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let id = lid(34);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 2 * 2 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 2, 2, 2, 2, &rgba).unwrap();
        w.translate_layer(id, 4, 3).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        // Old origin should be empty
        let o_old = (2 * 16 + 2) * 4;
        assert_eq!(flat[o_old + 3], 0);
        // New origin has red
        let o_new = ((2 + 3) * 16 + (2 + 4)) * 4;
        assert_eq!(flat[o_new], 200);
        assert_eq!(flat[o_new + 3], 255);
    }

    #[test]
    fn rasterize_layer_style_bakes_and_clears() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let id = lid(303);
        // Opaque white leaf so colour overlay is visible.
        let mut white = vec![255u8; 8 * 8 * 4];
        for px in white.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 8, 8, &white).unwrap();
        w.set_layer_style_preset_params(
            id,
            "colorOverlay",
            true,
            None,
            None,
            Some(255),
            Some([0, 0, 255]),
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        assert!(w.styles.contains_key(&id));
        w.rasterize_layer_style(id).unwrap();
        assert!(!w.styles.contains_key(&id), "style cleared after bake");
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // Blue overlay baked into pixels.
        assert!(flat[2] > 200 && flat[0] < 50, "baked blue {:?}", &flat[0..4]);
    }

    #[test]
    fn last_dirty_expands_for_drop_shadow_style() {
        // Paint a small rect under a large drop shadow → dirty must cover shadow footprint.
        let mut w = PaintWorkspace::new(128, 128, 64).unwrap();
        let id = lid(301);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset_params(
            id,
            "dropShadow",
            true,
            Some(20.0), // distance
            Some(8.0),  // size/blur
            Some(255),
            None,
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        // Style apply dirties full canvas — clear and load a 4×4 dab at (40,40).
        w.last_dirty = None;
        let mut rgba = vec![0u8; 4 * 4 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 40, 40, 4, 4, &rgba).unwrap();
        let d = w.last_dirty().expect("dirty after load");
        let exp = w.style_write_expand_for(id);
        assert!(exp >= 20, "drop shadow write expand {exp}");
        // Dirty must extend at least ~expand px past the ink (clamped to canvas).
        assert!(
            d.width >= 4 + exp || d.x + d.width >= 44 + exp.min(20),
            "dirty {:?} must grow for style expand {exp}",
            d
        );
        assert!(
            d.x < 40,
            "dirty x should pad left of ink: {:?}",
            d
        );
    }

    #[test]
    fn max_style_write_expand_tracks_styles() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        assert_eq!(w.max_style_write_expand(), 0);
        let id = lid(302);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset(id, "outerGlow", true).unwrap();
        assert!(w.max_style_write_expand() > 0);
    }

    #[test]
    fn last_dirty_tracks_load() {
        let mut w = PaintWorkspace::new(64, 64, 32).unwrap();
        let id = lid(32);
        w.ensure_layer(id, false).unwrap();
        let rgba = vec![255u8; 8 * 8 * 4];
        w.load_layer_rgba(id, 4, 4, 8, 8, &rgba).unwrap();
        let d = w.last_dirty().expect("dirty after load");
        // P3-02: load marks dirty with style + 1px AA expand (no style → ±1).
        assert!(d.x <= 4 && d.y <= 4, "dirty origin pads ink: {:?}", d);
        assert!(
            d.x + d.width >= 12 && d.y + d.height >= 12,
            "dirty must cover ink 4,4 8×8: {:?}",
            d
        );
        assert!(d.width >= 8 && d.height >= 8, "dirty too small: {:?}", d);
    }

    #[test]
    fn clipping_masks_to_base_alpha() {
        // Base: opaque square left half. Clip layer: solid red full frame.
        // After clip, red only where base has alpha.
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let base = lid(50);
        let clip = lid(51);
        let mut base_px = vec![0u8; 8 * 8 * 4];
        for y in 0..8 {
            for x in 0..4 {
                let o = (y * 8 + x) * 4;
                base_px[o] = 255;
                base_px[o + 1] = 255;
                base_px[o + 2] = 255;
                base_px[o + 3] = 255;
            }
        }
        w.load_layer_rgba(base, 0, 0, 8, 8, &base_px).unwrap();
        let mut red = vec![0u8; 8 * 8 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(clip, 0, 0, 8, 8, &red).unwrap();
        w.set_layer_clipping(clip, true);
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // Left: red (clip on base). Right: transparent (no base).
        assert_eq!(flat[3], 255);
        assert!(flat[0] > 200);
        let right = (0 * 8 + 6) * 4;
        assert_eq!(flat[right + 3], 0);
    }

    #[test]
    fn work_path_round_trips_selection_bounds() {
        let mut ws = PaintWorkspace::new(32, 32, 128).unwrap();
        let id = lid(99);
        ws.ensure_layer(id, true).unwrap();
        ws.set_work_path_rect(4.0, 4.0, 12.0, 10.0).unwrap();
        assert!(ws.has_work_path());
        ws.work_path_to_selection(0.0).unwrap();
        let sel = ws.selection.as_ref().expect("selection after path");
        // Centre of rect should be selected
        assert_eq!(sel[(9 * 32 + 10) as usize], 255);
        ws.selection_to_work_path().unwrap();
        assert!(ws.has_work_path());
    }

    #[test]
    fn define_pattern_fill_and_fade() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let id = lid(91);
        w.ensure_layer(id, false).unwrap();
        // red 2×1 pattern
        let tile = vec![255u8, 0, 0, 255, 0, 255, 0, 255];
        w.define_pattern_rgba("p1", "chk", 2, 1, &tile).unwrap();
        w.fill_layer_pattern(id, "p1", 0, 0, 4, 2).unwrap();
        // After fill, fade base should exist from fill path
        assert!(w.fade_base.is_some());
        // Apply a filter to set fade base to pre-filter
        w.apply_filter(id, "invert", 1.0).unwrap();
        assert!(w.fade_base.is_some());
        w.fade_last_op(0.0).unwrap(); // restore pre-filter
        // Second fade should fail (consumed)
        assert!(w.fade_last_op(50.0).is_err());
    }

    #[test]
    fn pattern_overlay_uses_host_pattern_bitmap() {
        // White opaque leaf + red/green 2×1 pattern overlay at full opacity
        // should recolour leaf pixels from the tile.
        let mut w = PaintWorkspace::new(4, 2, 64).unwrap();
        let id = lid(92);
        let mut white = vec![0u8; 4 * 2 * 4];
        for px in white.chunks_exact_mut(4) {
            px[0] = 255;
            px[1] = 255;
            px[2] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 4, 2, &white).unwrap();
        let tile = vec![255u8, 0, 0, 255, 0, 255, 0, 255]; // R, G
        w.define_pattern_rgba("p-ov", "stripe", 2, 1, &tile).unwrap();
        w.set_layer_style_preset_params(
            id,
            "patternOverlay",
            true,
            None,
            Some(100.0),
            Some(255),
            None,
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let st = w.styles.get(&id).expect("style");
        let po = st.pattern_overlay.as_ref().expect("pattern overlay");
        assert_eq!(po.pattern_id, "p-ov");
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 2,
            })
            .unwrap();
        // x=0 samples red tile; x=1 samples green
        assert!(flat[0] > 200 && flat[1] < 50, "x0 red: {:?}", &flat[0..4]);
        assert!(flat[4 + 1] > 200 && flat[4] < 50, "x1 green: {:?}", &flat[4..8]);
    }

    #[test]
    fn pattern_overlay_binds_explicit_pattern_id_not_last() {
        // Two defined patterns; UI must pin the first by id, not silently last.
        let mut w = PaintWorkspace::new(4, 2, 64).unwrap();
        let id = lid(192);
        let mut white = vec![0u8; 4 * 2 * 4];
        for px in white.chunks_exact_mut(4) {
            px[0] = 255;
            px[1] = 255;
            px[2] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 4, 2, &white).unwrap();
        let a = vec![255u8, 0, 0, 255, 255, 0, 0, 255]; // solid red 2×1
        let b = vec![0u8, 0, 255, 255, 0, 0, 255, 255]; // solid blue 2×1
        w.define_pattern_rgba("pat-a", "red", 2, 1, &a).unwrap();
        w.define_pattern_rgba("pat-b", "blue", 2, 1, &b).unwrap();
        w.set_layer_style_preset_params(
            id,
            "patternOverlay",
            true,
            None,
            Some(100.0),
            Some(255),
            None,
            false,
            Some("pat-a"),
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let st = w.styles.get(&id).expect("style");
        let po = st.pattern_overlay.as_ref().expect("pattern overlay");
        assert_eq!(po.pattern_id, "pat-a");
        assert_ne!(po.pattern_id, "pat-b");
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 2,
            })
            .unwrap();
        assert!(
            flat[0] > 200 && flat[2] < 50,
            "explicit pat-a must sample red not blue: {:?}",
            &flat[0..4]
        );
    }

    #[test]
    fn gradient_overlay_maps_distance_angle_and_size_scale() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let id = lid(194);
        w.ensure_layer(id, false).unwrap();
        w.set_layer_style_preset_params(
            id,
            "gradientOverlay",
            true,
            Some(45.0),
            Some(120.0),
            Some(200),
            None,
            false,
            None,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let go = w
            .styles
            .get(&id)
            .and_then(|s| s.gradient_overlay.first())
            .expect("gradient overlay");
        assert!((go.angle_deg - 45.0).abs() < 0.01);
        assert!((go.scale - 120.0).abs() < 0.01);
        assert_eq!(go.common.opacity, 200);
    }

    #[test]
    fn pattern_overlay_scale_and_angle_from_preset_params() {
        let mut w = PaintWorkspace::new(4, 1, 64).unwrap();
        let id = lid(193);
        let mut white = vec![255u8; 4 * 1 * 4];
        for px in white.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(id, 0, 0, 4, 1, &white).unwrap();
        let tile = vec![255u8, 0, 0, 255, 0, 255, 0, 255];
        w.define_pattern_rgba("p-sc", "stripe", 2, 1, &tile).unwrap();
        // size=200 → scale 200%; distance=0 → angle 0
        w.set_layer_style_preset_params(
            id,
            "patternOverlay",
            true,
            Some(0.0),
            Some(200.0),
            Some(255),
            None,
            false,
            Some("p-sc"),
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let po = w
            .styles
            .get(&id)
            .and_then(|s| s.pattern_overlay.as_ref())
            .expect("po");
        assert!((po.scale - 200.0).abs() < 0.01);
        assert!((po.angle_deg - 0.0).abs() < 0.01);
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 1,
            })
            .unwrap();
        // 200% scale: x0 and x1 both red
        assert!(flat[0] > 200 && flat[1] < 50, "x0 red {:?}", &flat[0..4]);
        assert!(flat[4] > 200 && flat[5] < 50, "x1 red {:?}", &flat[4..8]);
    }

    #[test]
    fn select_layer_transparency_is_soft_a8() {
        // Diagonal soft alpha must survive as selection mask values, not a hard rect.
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let id = lid(93);
        let mut rgba = vec![0u8; 8 * 8 * 4];
        // Soft "glyph": center 2×2 full white, ring of 128 alpha.
        for y in 2..6 {
            for x in 2..6 {
                let o = (y * 8 + x) * 4;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                let edge = x == 2 || x == 5 || y == 2 || y == 5;
                rgba[o + 3] = if edge { 128 } else { 255 };
            }
        }
        w.load_layer_rgba(id, 0, 0, 8, 8, &rgba).unwrap();
        w.select_layer_transparency(id).unwrap();
        let sel = w.selection.as_ref().expect("sel");
        assert_eq!(sel[3 * 8 + 3], 255); // interior
        assert_eq!(sel[2 * 8 + 2], 128); // soft edge
        assert_eq!(sel[0], 0); // outside
        // Remove layer — selection must remain (type-mask temp-layer pattern).
        w.remove_layer(id);
        assert!(w.selection.is_some());
        assert_eq!(w.selection.as_ref().unwrap()[3 * 8 + 3], 255);
    }

    #[test]
    fn select_layer_channel_luminance_and_invert() {
        let mut w = PaintWorkspace::new(2, 1, 64).unwrap();
        let id = lid(94);
        w.ensure_layer(id, false).unwrap();
        // White and black
        let rgba = vec![255u8, 255, 255, 255, 0, 0, 0, 255];
        w.load_layer_rgba(id, 0, 0, 2, 1, &rgba).unwrap();
        w.select_layer_channel_ex(id, 4, false).unwrap();
        let sel = w.selection.as_ref().unwrap();
        assert!(sel[0] > 250);
        assert!(sel[1] < 5);
        w.select_layer_channel_ex(id, 4, true).unwrap();
        let inv = w.selection.as_ref().unwrap();
        assert!(inv[0] < 5);
        assert!(inv[1] > 250);
    }

    #[test]
    fn extra_channel_selection_round_trip_and_dab() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        w.upsert_extra_channel("ch-a", "Alpha 1", "alpha", 100, [128, 128, 128, 255])
            .unwrap();
        // Seed a selection rect then save into the channel.
        w.set_selection_rect(2, 2, 4, 4, "new").unwrap();
        w.selection_to_extra_channel("ch-a", "Alpha 1", "alpha")
            .unwrap();
        w.clear_selection();
        assert!(!w.has_selection());
        w.extra_channel_to_selection("ch-a", false).unwrap();
        assert!(w.has_selection());
        let sel = w.selection.as_ref().unwrap();
        // Interior of 2,2..5,5 should be selected.
        assert_eq!(sel[2 * 8 + 2], 255);
        assert_eq!(sel[0], 0);
        // Invert load.
        w.extra_channel_to_selection("ch-a", true).unwrap();
        let inv = w.selection.as_ref().unwrap();
        assert_eq!(inv[2 * 8 + 2], 0);
        assert_eq!(inv[0], 255);
        // Spot solidity + paint dab.
        w.upsert_extra_channel("ch-s", "Spot", "spot", 50, [255, 0, 255, 255])
            .unwrap();
        w.set_extra_channel_solidity("ch-s", 75).unwrap();
        // Dab centre at pixel centre so coverage peaks at 255.
        w.paint_extra_channel_dab("ch-s", 4.5, 4.5, 2.5, 255)
            .unwrap();
        w.extra_channel_to_selection("ch-s", false).unwrap();
        let s2 = w.selection.as_ref().unwrap();
        assert!(s2[4 * 8 + 4] > 200);
        w.delete_extra_channel("ch-a").unwrap();
        assert!(!w.has_extra_channel("ch-a"));
        let exp = w.export_extra_channel("ch-s").unwrap();
        assert_eq!(exp.0, "Spot");
        assert_eq!(exp.1, "spot");
        assert_eq!(exp.2, 75);
        assert!(exp.4.iter().any(|&v| v > 0));
        let list = w.list_extra_channels();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].0, "ch-s");
        assert_eq!(list[0].1, "Spot");
        assert_eq!(list[0].4[0], 255); // magenta R
    }

    #[test]
    fn select_layer_channel_uses_plane() {
        let mut w = PaintWorkspace::new(4, 1, 64).unwrap();
        let id = lid(90);
        w.ensure_layer(id, false).unwrap();
        // pixel0: R=200, pixel1: G=180
        let mut rgba = vec![0u8; 4 * 1 * 4];
        rgba[0] = 200;
        rgba[3] = 255;
        rgba[4] = 10;
        rgba[5] = 180;
        rgba[7] = 255;
        w.load_layer_rgba(id, 0, 0, 4, 1, &rgba).unwrap();
        w.select_layer_channel(id, 0).unwrap();
        let sel = w.selection.as_ref().expect("sel");
        assert_eq!(sel[0], 200);
        w.select_layer_channel(id, 1).unwrap();
        let sel = w.selection.as_ref().expect("sel g");
        assert_eq!(sel[1], 180);
    }

    #[test]
    fn work_path_to_layer_mask_retains_vector_path() {
        let mut ws = PaintWorkspace::new(32, 32, 64).unwrap();
        let id = lid(77);
        ws.ensure_layer(id, false).unwrap();
        ws.set_work_path_rect(4.0, 4.0, 12.0, 12.0).unwrap();
        ws.work_path_to_layer_mask(id, 0.0).unwrap();
        assert!(ws.has_layer_mask(id));
        assert!(ws.has_vector_mask_path(id));
        let exp = ws
            .export_layer_mask(id, false)
            .expect("export ok")
            .expect("mask present");
        assert_eq!(exp.4.len(), 32 * 32);
        // Clear removes vector source
        ws.clear_layer_mask(id).unwrap();
        assert!(!ws.has_vector_mask_path(id));
        // Re-apply and re-rasterize
        ws.set_work_path_rect(2.0, 2.0, 8.0, 8.0).unwrap();
        ws.work_path_to_layer_mask(id, 0.0).unwrap();
        ws.reraasterize_vector_mask(id, 0.0).unwrap();
        assert!(ws.has_layer_mask(id));
        let coords = ws.layer_vector_path_coords(id).expect("vector coords");
        assert!(coords.len() >= 6);
    }

    #[test]
    fn iris_blur_gallery_filter_runs() {
        let mut w = PaintWorkspace::new(32, 32, 16).unwrap();
        let id = lid(910);
        w.ensure_layer(id, false).unwrap();
        let mut rgba = vec![0u8; 32 * 32 * 4];
        // Opaque white disc
        for y in 12..20 {
            for x in 12..20 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        w.load_layer_rgba(id, 0, 0, 32, 32, &rgba).unwrap();
        w.apply_filter(id, "irisBlur", 3.0).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        assert_eq!(flat.len(), 32 * 32 * 4);
        // Centre of disc should stay bright (iris keeps centre sharp).
        let mid = (16 * 32 + 16) * 4;
        assert!(flat[mid] > 200, "centre {:?}", &flat[mid..mid + 4]);
    }

    #[test]
    fn gaussian_blur_filter_changes_pixels() {
        let mut w = PaintWorkspace::new(32, 32, 64).unwrap();
        let layer = lid(40);
        let mut rgba = vec![0u8; 32 * 32 * 4];
        // sharp white square in centre
        for y in 12..20 {
            for x in 12..20 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        w.load_layer_rgba(layer, 0, 0, 32, 32, &rgba).unwrap();
        let before = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        w.apply_filter(layer, "gaussianBlur", 2.0).unwrap();
        let after = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        // Pixel just outside the square should brighten from bleed.
        let o = (11 * 32 + 16) * 4;
        assert!(after[o] > before[o] || after[o + 3] > before[o + 3]);
    }

    #[test]
    fn mask_density_scales_and_feather_softens() {
        let mut w = PaintWorkspace::new(8, 8, 8).unwrap();
        let layer = lid(91);
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        // Half mask
        let mut mask = vec![0u8; 64];
        for i in 0..32 {
            mask[i] = 255;
        }
        w.set_layer_mask_a8(layer, &mask).unwrap();
        w.set_layer_mask_params(layer, Some(128), Some(0.0)).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // Left half density 50% → alpha ~128
        assert!((flat[3] as i32 - 128).abs() < 4);
        w.set_layer_mask_params(layer, Some(255), Some(2.0)).unwrap();
        assert_eq!(w.layer_mask_meta(layer).feather, 2.0);
        let json = w.export_layer_style_json(layer);
        assert!(json.is_none()); // no style
        w.set_layer_style_preset(layer, "dropShadow", true).unwrap();
        let json2 = w.export_layer_style_json(layer);
        assert!(json2.is_some());
        // Round-trip import
        let j = json2.unwrap();
        w.import_layer_style_json(layer, &j).unwrap();
        let j3 = w.export_layer_style_json(layer);
        assert!(j3.is_some());
    }

    #[test]
    fn global_light_defaults_and_updates() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let g0 = w.global_light();
        assert!((g0.angle_deg - 30.0).abs() < 1e-3);
        assert!((g0.altitude_deg - 30.0).abs() < 1e-3);
        w.set_global_light(120.0, 45.0);
        let g1 = w.global_light();
        assert!((g1.angle_deg - 120.0).abs() < 1e-3);
        assert!((g1.altitude_deg - 45.0).abs() < 1e-3);
        // Wrap / clamp
        w.set_global_light(400.0, 100.0);
        assert!((w.global_light().angle_deg - 40.0).abs() < 1e-3);
        assert!((w.global_light().altitude_deg - 90.0).abs() < 1e-3);
    }

    #[test]
    fn reveal_hide_apply_and_paint_mask_dab() {
        let mut w = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(89);
        let mut rgba = vec![0u8; 16 * 16 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        w.hide_all_layer_mask(layer).unwrap();
        w.paint_layer_mask_dab(layer, 8.0, 8.0, 4.0, 255, 1.0, 1.0)
            .unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        let centre = (8 * 16 + 8) * 4 + 3;
        assert!(flat[centre] > 200, "dab should reveal centre");
        assert_eq!(flat[3], 0, "corner still hidden");
        w.apply_layer_mask(layer).unwrap();
        assert!(!w.has_layer_mask(layer));
        let flat2 = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        // After apply, corner stays transparent (baked).
        assert_eq!(flat2[3], 0);
    }

    #[test]
    fn layer_mask_multiplies_alpha_on_flatten() {
        let mut w = PaintWorkspace::new(8, 8, 8).unwrap();
        let layer = lid(88);
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        // Left half revealed, right half hidden
        let mut mask = vec![0u8; 8 * 8];
        for y in 0..8 {
            for x in 0..4 {
                mask[y * 8 + x] = 255;
            }
        }
        w.set_layer_mask_a8(layer, &mask).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(flat[3], 255); // left revealed
        let right = (0 * 8 + 6) * 4 + 3;
        assert_eq!(flat[right], 0); // right masked out
        w.clear_layer_mask(layer).unwrap();
        let flat2 = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(flat2[right], 255);
    }

    #[test]
    fn empty_layers_skipped_in_roi_flatten() {
        // Exit #3: many empty layers must not poison composite vs a single painted layer.
        let mut w = PaintWorkspace::new(32, 32, 32).unwrap();
        let painted = lid(70);
        let mut patch = vec![0u8; 4 * 4 * 4];
        for px in patch.chunks_exact_mut(4) {
            px[0] = 40;
            px[1] = 80;
            px[2] = 120;
            px[3] = 255;
        }
        w.load_layer_rgba(painted, 8, 8, 4, 4, &patch).unwrap();
        for n in 0..20u128 {
            let empty = lid(100 + n);
            w.ensure_layer(empty, false).unwrap();
        }
        let full = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let i = ((8 * 32 + 8) * 4) as usize;
        assert_eq!(full[i], 40);
        assert_eq!(full[i + 3], 255);
        // Far ROI with no content → fully transparent
        let empty_roi = w
            .flatten_rgba(DocRect {
                x: 24,
                y: 24,
                width: 4,
                height: 4,
            })
            .unwrap();
        assert!(empty_roi.iter().all(|&b| b == 0));
    }

    #[test]
    fn multiply_blend_darkens_stack() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let bg = lid(30);
        let top = lid(31);
        w.ensure_layer(bg, true).unwrap(); // white
        let mut red = vec![0u8; 8 * 8 * 4];
        for px in red.chunks_exact_mut(4) {
            px[0] = 255;
            px[3] = 255;
        }
        w.load_layer_rgba(top, 0, 0, 8, 8, &red).unwrap();
        w.set_layer_blend_params(top, Some(255), Some(BlendMode::MULTIPLY));
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // white × red under multiply → red-ish; not pure white
        assert!(flat[0] > 200);
        assert!(flat[1] < 30);
        assert!(flat[2] < 30);
    }

    #[test]
    fn half_opacity_softens_cover() {
        let mut w = PaintWorkspace::new(4, 4, 64).unwrap();
        let bg = lid(32);
        let top = lid(33);
        w.ensure_layer(bg, true).unwrap();
        let mut black = vec![0u8; 4 * 4 * 4];
        for px in black.chunks_exact_mut(4) {
            px[3] = 255;
        }
        w.load_layer_rgba(top, 0, 0, 4, 4, &black).unwrap();
        w.set_layer_blend_params(top, Some(128), None);
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 4,
            })
            .unwrap();
        // mid gray between white and black
        assert!(flat[0] > 100 && flat[0] < 160);
    }

    #[test]
    fn posterize_display_lut_quantizes() {
        let mut w = PaintWorkspace::new(8, 8, 64).unwrap();
        let layer = lid(22);
        // mid-gray fill
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 100;
            px[1] = 100;
            px[2] = 100;
            px[3] = 255;
        }
        w.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        w.set_display_lut_kind("posterize", 2).unwrap();
        let flat = w
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        // 2-level posterize of 100 → 0 or 255
        assert!(flat[0] == 0 || flat[0] == 255);
    }

    #[test]
    fn load_striped_chunks_match_full_load() {
        // Adversarial: two horizontal strips should equal one full load.
        let mut full = PaintWorkspace::new(8, 4, 64).unwrap();
        let mut chunked = PaintWorkspace::new(8, 4, 64).unwrap();
        let layer = lid(10);
        let mut rgba = vec![0u8; 8 * 4 * 4];
        for i in 0..(8 * 4) {
            rgba[i * 4] = (i as u8).wrapping_mul(3);
            rgba[i * 4 + 1] = 10;
            rgba[i * 4 + 2] = 20;
            rgba[i * 4 + 3] = 255;
        }
        full.load_layer_rgba(layer, 0, 0, 8, 4, &rgba).unwrap();
        // strip 0: y=0..2, strip 1: y=2..4
        let stride = 8 * 4;
        chunked
            .load_layer_rgba(layer, 0, 0, 8, 2, &rgba[0..stride * 2])
            .unwrap();
        chunked
            .load_layer_rgba(layer, 0, 2, 8, 2, &rgba[stride * 2..])
            .unwrap();
        let roi = DocRect {
            x: 0,
            y: 0,
            width: 8,
            height: 4,
        };
        let a = full.flatten_rgba(roi).unwrap();
        let b = chunked.flatten_rgba(roi).unwrap();
        assert_eq!(a, b);
    }

    /// Phase 3 exit #3 — measured wall-clock on paint-host flatten (this machine).
    ///
    /// Builds 60 pixel layers + 20 "adjustment-like" solid layers (blend/opacity),
    /// changes one opacity (parameter change), measures ROI flatten (interactive path)
    /// and full-canvas flatten (honesty). Gate: ROI p50 < 100 ms.
    #[test]
    fn interactive_60_layer_20_adj_roi_under_100ms() {
        use std::time::Instant;

        // Fit-on-screen-ish working size for a 1080p display (document larger than view).
        let doc_w = 2048i32;
        let doc_h = 2048i32;
        let mut w = PaintWorkspace::new(doc_w, doc_h, 128).unwrap();

        // 60 paint layers: bg is a single white tile (not fill_white all tiles — that is O(canvas)
        // setup cost, not interactive cost). Remaining layers sparse 32² stamps.
        // Sparse + empty-skip is the interactive path the product uses for dirty ROI.
        let bg = lid(10_000);
        w.ensure_layer(bg, false).unwrap();
        {
            let mut white = vec![255u8; 128 * 128 * 4];
            for px in white.chunks_exact_mut(4) {
                px[3] = 255;
            }
            // Cover the dirty ROI region with white so composite is meaningful.
            w.load_layer_rgba(bg, 512, 512, 128, 128, &white).unwrap();
            w.load_layer_rgba(bg, 640, 512, 128, 128, &white).unwrap();
            w.load_layer_rgba(bg, 512, 640, 128, 128, &white).unwrap();
            w.load_layer_rgba(bg, 640, 640, 128, 128, &white).unwrap();
        }
        for i in 1u128..=59 {
            let id = lid(10_000 + i);
            w.ensure_layer(id, false).unwrap();
            // Small opaque blob; most miss the dirty ROI → empty-skip.
            let mut stamp = vec![0u8; 32 * 32 * 4];
            for px in stamp.chunks_exact_mut(4) {
                px[0] = (i as u8).wrapping_mul(3);
                px[1] = 40;
                px[2] = 80;
                px[3] = 200;
            }
            // Cluster ~15 layers into the dirty ROI; rest elsewhere (empty-skip).
            let (ox, oy) = if i <= 15 {
                (512 + ((i as i32) * 8) % 200, 512 + ((i as i32) * 11) % 200)
            } else {
                (
                    ((i as i32) * 17) % (doc_w - 32),
                    ((i as i32) * 31) % (doc_h - 32),
                )
            };
            w.load_layer_rgba(id, ox, oy, 32, 32, &stamp).unwrap();
        }

        // 20 adjustment-like layers: full-canvas tint tiles at low opacity (heavy path contributors).
        for i in 0u128..20 {
            let id = lid(20_000 + i);
            w.ensure_layer(id, false).unwrap();
            // One 128² tile of colour — adj-layer-ish cost without full LUT stack.
            let mut tile = vec![0u8; 128 * 128 * 4];
            for px in tile.chunks_exact_mut(4) {
                px[0] = 255;
                px[1] = (i as u8).wrapping_mul(10);
                px[2] = 0;
                px[3] = 32; // low fill like adjustment
            }
            let ox = ((i as i32) * 64) % (doc_w - 128);
            let oy = ((i as i32) * 48) % (doc_h - 128);
            w.load_layer_rgba(id, ox, oy, 128, 128, &tile).unwrap();
            w.set_layer_blend_params(id, Some(180), None);
        }

        // Parameter change: opacity on one adj-like layer.
        let target = lid(20_000 + 7);
        w.set_layer_blend_params(target, Some(120), None);

        // Interactive dirty ROI at fit-zoom (viewport-sized ~256² after fit of 2k).
        let dirty = DocRect {
            x: 512,
            y: 512,
            width: 256,
            height: 256,
        };

        // Warmup + sample counts: lighter in debug (smoke only); full gate in release.
        let (warmup_n, sample_n, do_full) = if cfg!(debug_assertions) {
            (1usize, 3usize, false)
        } else {
            (3usize, 25usize, true)
        };
        for _ in 0..warmup_n {
            let _ = w.flatten_rgba(dirty).unwrap();
        }

        let mut samples_ms = Vec::with_capacity(sample_n);
        for i in 0..sample_n {
            // Re-tweak param each sample (real interactive path).
            let op = 100 + ((i * 3) % 80) as u8;
            w.set_layer_blend_params(target, Some(op), None);
            let t0 = Instant::now();
            let buf = w.flatten_rgba(dirty).unwrap();
            let ms = t0.elapsed().as_secs_f64() * 1000.0;
            assert_eq!(buf.len(), 256 * 256 * 4);
            samples_ms.push(ms);
        }
        samples_ms.sort_by(|a, b| a.partial_cmp(b).unwrap());
        let p50 = samples_ms[samples_ms.len() / 2];
        let p95 = samples_ms[((samples_ms.len() as f64 * 0.95) as usize).min(samples_ms.len() - 1)];

        let full_ms = if do_full {
            let full = DocRect {
                x: 0,
                y: 0,
                width: doc_w,
                height: doc_h,
            };
            let t_full0 = Instant::now();
            let full_buf = w.flatten_rgba(full).unwrap();
            let ms = t_full0.elapsed().as_secs_f64() * 1000.0;
            assert_eq!(full_buf.len(), (doc_w * doc_h * 4) as usize);
            ms
        } else {
            -1.0
        };

        eprintln!(
            "interactive_60L exit#3: ROI256 p50={p50:.2}ms p95={p95:.2}ms full2k={full_ms:.2}ms (60 paint + 20 adj-like)"
        );

        // Product gate: ROI interactive path < 100 ms p50 — **release only**.
        // Debug builds are ~10–30× slower; do not gate on them.
        if cfg!(debug_assertions) {
            eprintln!(
                "interactive_60L: debug build — gate skipped (p50={p50:.2}ms). Run --release to enforce."
            );
        } else {
            assert!(
                p50 < 100.0,
                "exit #3 fail: ROI p50 {p50:.2} ms >= 100 ms (p95={p95:.2}, full={full_ms:.2})"
            );
        }
    }
}