//! Export / import [`PaintWorkspace`] as `.psy` ZIP — **P2-33 depth**.
//!
//! Tile-addressed blobs under `tiles/<hash>.bin` plus `manifest.json`.
//! Round-trips sparse stores (absent tiles stay absent). ADR-031: pixels only
//! as content-addressed blobs, never embedded in the DocTree JSON.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use std::collections::BTreeMap;

use psyclone_protocol::{DocRect, LayerId, PsyError, PsyErrorCode, PsyResult, TileCoord};

use super::format::{
    PSY_MANIFEST_VERSION, PsyArchive, PsyLayerEntry, PsyManifest, PsyStoreEntry, parse_manifest,
};
use super::zip::{package_psy, put_tile_blob, read_zip_entry};
use crate::document::BlendMode;
use crate::paint::PaintWorkspace;

/// Per-layer tile index stored at `layers/<layerId>.json`.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct LayerTileIndex {
    layer_id: String,
    store_id: u32,
    tile_size: u16,
    /// `"col,row"` → content hash
    tiles: BTreeMap<String, String>,
}

/// Package the paint workspace into a `.psy` STORE zip.
pub fn package_paint_workspace(ws: &mut PaintWorkspace) -> PsyResult<Vec<u8>> {
    let mut arch = PsyArchive {
        manifest: None,
        blobs: BTreeMap::new(),
    };
    let mut layers = Vec::new();
    let mut stores = Vec::new();

    let order: Vec<LayerId> = ws.layer_order().to_vec();
    for (i, layer_id) in order.iter().enumerate() {
        let store = ws
            .store_mut(*layer_id)
            .ok_or_else(|| PsyError::new(PsyErrorCode::InvalidDocument, "layer store missing"))?;
        let store_id = store.id().0;
        let tile_size = store.tile_size();
        let mut index = LayerTileIndex {
            layer_id: layer_id.0.to_string(),
            store_id,
            tile_size,
            tiles: BTreeMap::new(),
        };
        let depth_u8 = match store.depth() {
            crate::tiles::BitDepth::U8 => 8,
            crate::tiles::BitDepth::U16 => 16,
            crate::tiles::BitDepth::F32 => 32,
        };
        let mut store_entry = PsyStoreEntry {
            id: store_id,
            tile_size,
            depth: depth_u8,
            tiles: BTreeMap::new(),
        };

        let coords = store.present_coords();
        for coord in coords {
            if coord.level != 0 {
                continue;
            }
            let data = store.read(coord)?;
            let bytes = data.bytes.as_ref();
            let h = put_tile_blob(&mut arch, bytes);
            let key = format!("{},{}", coord.col, coord.row);
            let path = format!("tiles/{h}.bin");
            index.tiles.insert(key, h.clone());
            store_entry.tiles.insert(h, path);
        }

        let idx_json = serde_json::to_vec(&index)
            .map_err(|e| PsyError::new(PsyErrorCode::CodecError, e.to_string()))?;
        let idx_path = format!("layers/{}.json", layer_id.0);
        arch.blobs.insert(idx_path, idx_json);

        // Preserve flatten params so undo/redo does not reset blend/opacity/vis.
        let blend = ws.layer_blend(*layer_id);
        let blend_s = String::from_utf8_lossy(&blend.0).into_owned();
        let name = ws
            .layer_name(*layer_id)
            .map(String::from)
            .unwrap_or_else(|| format!("Layer{i}"));
        layers.push(PsyLayerEntry {
            id: layer_id.0.to_string(),
            name,
            parent: None,
            frac: format!("{i:04}"),
            visible: ws.layer_visible(*layer_id),
            opacity: ws.layer_opacity(*layer_id),
            blend_mode: blend_s,
            kind: "pixel".into(),
            tiles: Some(store_id),
        });
        stores.push(store_entry);

        // Layer styles ride along so Undo / Redo snapshots and .psy keep them.
        if let Some(json) = ws.export_layer_style_json(*layer_id) {
            arch.blobs
                .insert(format!("styles/{}.json", layer_id.0), json.into_bytes());
        }
    }

    let man_depth = match ws.working_depth() {
        crate::tiles::BitDepth::U8 => 8,
        crate::tiles::BitDepth::U16 => 16,
        crate::tiles::BitDepth::F32 => 32,
    };
    arch.manifest = Some(PsyManifest {
        format_version: PSY_MANIFEST_VERSION,
        document_id: "paint-workspace".into(),
        revision: ws.revision(),
        canvas: DocRect {
            x: 0,
            y: 0,
            width: ws.width(),
            height: ws.height(),
        },
        color_mode: "Rgb".into(),
        bit_depth: man_depth,
        color_space: "Srgb".into(),
        title: "Psyclone".into(),
        resolution_ppi: 72.0,
        layers,
        stores,
    });

    package_psy(&arch)
}

/// Replace the workspace from a `.psy` zip produced by [`package_paint_workspace`].
pub fn import_paint_workspace(zip: &[u8]) -> PsyResult<PaintWorkspace> {
    let man_bytes = read_zip_entry(zip, "manifest.json")?;
    let man_str = std::str::from_utf8(&man_bytes)
        .map_err(|_| PsyError::new(PsyErrorCode::CodecError, "manifest not utf8"))?;
    let man = parse_manifest(man_str)
        .map_err(|e| PsyError::new(PsyErrorCode::CodecError, e.to_string()))?;

    let tile_size = man.stores.first().map(|s| s.tile_size).unwrap_or(128);
    let mut ws = PaintWorkspace::new(man.canvas.width, man.canvas.height, tile_size)?;
    // Restore working depth from manifest (prefer store entry depth when present).
    // F32 interactive paint is still refused — fall back to U16 when depth is 32.
    let depth_u8 = man.stores.first().map(|s| s.depth).unwrap_or(man.bit_depth);
    let want = match depth_u8 {
        16 => crate::tiles::BitDepth::U16,
        32 => crate::tiles::BitDepth::F32,
        _ => crate::tiles::BitDepth::U8,
    };
    if want != crate::tiles::BitDepth::U8 {
        ws.convert_working_depth(want)?;
    }

    for layer in &man.layers {
        if layer.kind != "pixel" {
            continue;
        }
        let lid = LayerId::parse(&layer.id).map_err(|e| {
            PsyError::new(
                PsyErrorCode::CodecError,
                format!("layer id not a ULID: {e}"),
            )
        })?;
        let idx_path = format!("layers/{}.json", layer.id);
        let idx_bytes = read_zip_entry(zip, &idx_path)?;
        let index: LayerTileIndex = serde_json::from_slice(&idx_bytes)
            .map_err(|e| PsyError::new(PsyErrorCode::CodecError, e.to_string()))?;

        ws.ensure_layer(lid, false)?;
        // Restore blend / opacity / visibility recorded at package time.
        let mut bkey = *b"norm";
        let bb = layer.blend_mode.as_bytes();
        for (i, c) in bb.iter().take(4).enumerate() {
            bkey[i] = *c;
        }
        ws.set_layer_blend_params(lid, Some(layer.opacity), Some(BlendMode::from_bytes(bkey)));
        ws.set_layer_visible(lid, layer.visible);
        if !layer.name.is_empty() {
            ws.set_layer_name(lid, layer.name.clone());
        }
        let style_path = format!("styles/{}.json", layer.id);
        if let Some(json) = read_zip_entry(zip, &style_path)
            .ok()
            .and_then(|bytes| String::from_utf8(bytes).ok())
        {
            ws.import_layer_style_json(lid, &json)?;
        }

        let store = ws
            .store_mut(lid)
            .ok_or_else(|| PsyError::new(PsyErrorCode::Internal, "store after ensure"))?;

        for (key, hash) in &index.tiles {
            let mut parts = key.split(',');
            let col: i32 = parts
                .next()
                .and_then(|s| s.parse().ok())
                .ok_or_else(|| PsyError::new(PsyErrorCode::CodecError, "bad tile key"))?;
            let row: i32 = parts
                .next()
                .and_then(|s| s.parse().ok())
                .ok_or_else(|| PsyError::new(PsyErrorCode::CodecError, "bad tile key"))?;
            let path = format!("tiles/{hash}.bin");
            let blob = read_zip_entry(zip, &path)?;
            let coord = TileCoord { col, row, level: 0 };
            let dest = store.write(coord)?;
            if dest.len() != blob.len() {
                return Err(
                    PsyError::new(PsyErrorCode::CodecError, "tile blob size mismatch")
                        .with_context("expected", dest.len().to_string())
                        .with_context("got", blob.len().to_string()),
                );
            }
            dest.copy_from_slice(&blob);
        }
    }

    Ok(ws)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::paint::tip::BrushTip;
    use crate::paint::{PaintColor, stamp_dab};
    use psyclone_protocol::Ulid;

    fn lid(n: u128) -> LayerId {
        LayerId::from(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn paint_workspace_preserves_blend_and_opacity() {
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(99);
        ws.ensure_layer(layer, false).unwrap();
        ws.set_layer_blend_params(layer, Some(128), Some(BlendMode::MULTIPLY));
        ws.set_layer_visible(layer, false);
        let zip = package_paint_workspace(&mut ws).unwrap();
        let restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.layer_opacity(layer), 128);
        assert_eq!(restored.layer_blend(layer), BlendMode::MULTIPLY);
        assert!(!restored.layer_visible(layer));
    }

    #[test]
    fn paint_workspace_preserves_layer_style() {
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(77);
        ws.ensure_layer(layer, false).unwrap();
        ws.set_layer_style_preset(layer, "dropShadow", true)
            .unwrap();
        let before = ws.export_layer_style_json(layer);
        assert!(before.is_some());
        let zip = package_paint_workspace(&mut ws).unwrap();
        let restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.export_layer_style_json(layer), before);
    }

    #[test]
    fn paint_workspace_psy_roundtrip() {
        let mut ws = PaintWorkspace::new(64, 64, 64).unwrap();
        let layer = lid(42);
        ws.ensure_layer(layer, false).unwrap();
        let store = ws.store_mut(layer).unwrap();
        stamp_dab(
            store,
            20.0,
            20.0,
            BrushTip {
                diameter_px: 8.0,
                hardness: 1.0,
            },
            PaintColor {
                r: 200,
                g: 10,
                b: 10,
                a: 255,
            },
            1.0,
            false,
        )
        .unwrap();

        let zip = package_paint_workspace(&mut ws).unwrap();
        assert!(!zip.is_empty());
        let names = crate::psy::list_zip_names(&zip).unwrap();
        assert!(names.iter().any(|n| n == "manifest.json"));
        assert!(names.iter().any(|n| n.starts_with("tiles/")));
        assert!(names.iter().any(|n| n.starts_with("layers/")));

        let mut restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.width(), 64);
        assert_eq!(restored.height(), 64);
        let flat = restored
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 64,
                height: 64,
            })
            .unwrap();
        let i = ((20 * 64 + 20) * 4) as usize;
        assert_eq!(flat[i], 200);
        assert_eq!(flat[i + 3], 255);
    }

    #[test]
    fn paint_workspace_psy_roundtrips_layer_names() {
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let bg = lid(1);
        let mid = lid(2);
        let top = lid(3);
        ws.ensure_layer(bg, false).unwrap();
        ws.ensure_layer(mid, false).unwrap();
        ws.ensure_layer(top, false).unwrap();
        ws.set_layer_name(bg, "Background");
        ws.set_layer_name(mid, "Sketch");
        ws.set_layer_name(top, "Highlights");

        let zip = package_paint_workspace(&mut ws).unwrap();
        let restored = import_paint_workspace(&zip).unwrap();

        assert_eq!(restored.layer_name(bg), Some("Background"));
        assert_eq!(restored.layer_name(mid), Some("Sketch"));
        assert_eq!(restored.layer_name(top), Some("Highlights"));
    }

    #[test]
    fn paint_workspace_psy_unnamed_layers_stay_unnamed() {
        // When the caller never set a name, export falls back to "Layer{i}"
        // and import restores that generic name — still a round-trip.
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let only = lid(5);
        ws.ensure_layer(only, false).unwrap();
        let zip = package_paint_workspace(&mut ws).unwrap();
        let restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.layer_name(only), Some("Layer0"));
    }

    #[test]
    fn empty_workspace_packages() {
        let mut ws = PaintWorkspace::new(16, 16, 64).unwrap();
        let zip = package_paint_workspace(&mut ws).unwrap();
        let restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.width(), 16);
    }

    #[test]
    fn paint_workspace_preserves_u16_working_depth() {
        use crate::tiles::BitDepth;
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(7);
        ws.ensure_layer(layer, false).unwrap();
        ws.convert_working_depth(BitDepth::U16).unwrap();
        assert_eq!(ws.working_depth(), BitDepth::U16);
        {
            let store = ws.store_mut(layer).unwrap();
            stamp_dab(
                store,
                10.0,
                10.0,
                BrushTip {
                    diameter_px: 6.0,
                    hardness: 1.0,
                },
                PaintColor {
                    r: 10,
                    g: 200,
                    b: 10,
                    a: 255,
                },
                1.0,
                false,
            )
            .unwrap();
        }
        let zip = package_paint_workspace(&mut ws).unwrap();
        let man_bytes = crate::psy::read_zip_entry(&zip, "manifest.json").unwrap();
        let man_str = std::str::from_utf8(&man_bytes).unwrap();
        assert!(
            man_str.contains("\"bitDepth\": 16") || man_str.contains("\"bitDepth\":16"),
            "manifest should record 16-bit: {man_str}"
        );
        let mut restored = import_paint_workspace(&zip).unwrap();
        assert_eq!(restored.working_depth(), BitDepth::U16);
        let flat = restored
            .flatten_rgba(DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let i = ((10 * 32 + 10) * 4) as usize;
        assert_eq!(flat[i + 1], 200);
        assert_eq!(flat[i + 3], 255);
    }
}
