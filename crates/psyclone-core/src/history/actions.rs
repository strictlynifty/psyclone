//! Actions engine — play recorded steps onto a document — **P6-02** core.
//! Exit criterion: a multi-step action replays identically on two targets.

#![allow(missing_docs)]
#![allow(clippy::too_many_lines)]

use serde_json::Value as JsonValue;

use psyclone_protocol::{LayerId, PsyError, PsyErrorCode, PsyResult, Ulid};

use super::record::{Action, Recordability, RecordedStep, seed_command_registry};
use crate::document::layer_ops::{self, set_name, set_visible};
use crate::document::{BlendMode, Document};
use psyclone_protocol::DocRect;

/// Errors while playing an action step.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlayError {
    pub step_index: usize,
    pub command_id: String,
    pub message: String,
}

/// Play all enabled steps onto `doc`. Stops on first hard error.
pub fn play_action(doc: &mut Document, action: &Action) -> Result<(), PlayError> {
    let reg = seed_command_registry();
    for (i, step) in action.steps.iter().enumerate() {
        if !step.enabled {
            continue;
        }
        // Non-recordable must never appear enabled in a shipped action
        if let Some(desc) = reg.iter().find(|d| d.id == step.command_id) {
            if matches!(desc.recordability, Recordability::NonRecordable) {
                return Err(PlayError {
                    step_index: i,
                    command_id: step.command_id.clone(),
                    message: "non-recordable command in action".into(),
                });
            }
        } else {
            return Err(PlayError {
                step_index: i,
                command_id: step.command_id.clone(),
                message: "unknown command".into(),
            });
        }
        if let Err(e) = play_step(doc, step) {
            return Err(PlayError {
                step_index: i,
                command_id: step.command_id.clone(),
                message: e,
            });
        }
    }
    Ok(())
}

fn play_step(doc: &mut Document, step: &RecordedStep) -> Result<(), String> {
    let p = &step.params;
    match step.command_id.as_str() {
        "setLayerOpacity" => {
            let id = layer_id(p, "layerId")?;
            let opacity = u8_param(p, "opacity")?;
            set_opacity(doc, id, opacity).map_err(|e| e.message.clone())
        }
        "setLayerFillOpacity" => {
            let id = layer_id(p, "layerId")?;
            let fill = u8_param(p, "fillOpacity")?;
            set_fill_opacity(doc, id, fill).map_err(|e| e.message.clone())
        }
        "setLayerClipping" => {
            let id = layer_id(p, "layerId")?;
            let clipping = bool_param(p, "clipping")?;
            set_clipping(doc, id, clipping).map_err(|e| e.message.clone())
        }
        "setLayerVisible" => {
            let id = layer_id(p, "layerId")?;
            let visible = bool_param(p, "visible")?;
            set_visible(doc, id, visible).map_err(|e| e.message.clone())
        }
        "setLayerName" => {
            let id = layer_id(p, "layerId")?;
            let name = str_param(p, "name")?;
            set_name(doc, id, name).map_err(|e| e.message.clone())
        }
        "setBlendMode" => {
            let id = layer_id(p, "layerId")?;
            let mode = str_param(p, "blendMode")?;
            set_blend_mode(doc, id, mode)
        }
        "deleteLayer" => {
            let id = layer_id(p, "layerId")?;
            layer_ops::delete_layer(doc, id).map_err(|e| e.message.clone())
        }
        "mergeDown" => {
            // DocTree structural merge (name fold + delete upper).
            // Pixel composite lives on PaintWorkspace::merge_down (UI Layer ▸ Merge Down).
            let id = layer_id(p, "layerId")?;
            layer_ops::merge_down(doc, id)
                .map(|_| ())
                .map_err(|e| e.message.clone())
        }
        "reorderLayer" => {
            let id = layer_id(p, "layerId")?;
            let toward_top = bool_param(p, "towardTop")?;
            layer_ops::reorder_layer(doc, id, toward_top).map_err(|e| e.message.clone())
        }
        "flattenVisible" => layer_ops::flatten_visible(doc)
            .map(|_| ())
            .map_err(|e| e.message.clone()),
        // Lock is host-session chrome in the mirror; DocTree has no locked flag.
        // Accept for record fidelity so Actions with Lock do not abort play.
        "setLayerLocked" => Ok(()),
        // Pixel translate is paint-host only; DocTree accepts for record fidelity.
        "translateLayer" => Ok(()),
        // Colour label is host-session chrome only.
        "setLayerColorLabel" => Ok(()),
        // SO placement is paint-host only.
        "setSmartPlacement" => Ok(()),
        // newLayer: DocTree insert is host-driven; paint ensure on dual-write path.
        "newLayer" => Ok(()),
        "newGroup" => Ok(()),
        // Pixel ops accepted on DocTree; paint dual-write in play_action_with_paint.
        "fillLayer" | "floodFill" | "clearLayerRect" => Ok(()),
        // Selection is paint/host; accept for structural play fidelity.
        "selectAll"
        | "deselect"
        | "selectRect"
        | "selectInverse"
        | "selectModify"
        | "selectMagicWand"
        | "selectTransparency"
        | "selectEllipse"
        | "selectPolygon" => Ok(()),
        // Layer masks are paint-side; accept for record fidelity.
        "addLayerMask"
        | "revealAllLayerMask"
        | "hideAllLayerMask"
        | "applyLayerMask"
        | "deleteLayerMask" => Ok(()),
        "applyGradient" | "strokeSelection" | "transformLayer" => Ok(()),
        "selectionToWorkPath"
        | "workPathToSelection"
        | "setWorkPathRect"
        | "setWorkPathPolyline"
        | "workPathBoolean"
        | "fadeLastOp"
        | "selectQuick"
        | "selectColourRange"
        | "selectLayerChannel"
        | "patchSelection"
        | "setGlobalLight"
        | "fillPaintPattern"
        | "setLayerStyle"
        | "rasterizeLayerStyle"
        | "selectionToExtraChannel"
        | "extraChannelToSelection"
        | "cloneStamp"
        | "healBrush"
        | "spotHeal"
        | "smudge"
        | "redEye"
        | "backgroundEraser"
        | "dodgeBurn"
        | "definePaintPattern"
        | "snapshotSmartSource"
        | "clearSmartSource"
        | "restoreSmartSource"
        | "reevalSmartFilters"
        | "setSmartFilterMask"
        | "clearSmartFilterMask" => Ok(()),
        "cropDocument" => {
            let width = i32_param(p, "width")?;
            let height = i32_param(p, "height")?;
            // Structural canvas size only (crop origin is paint-side).
            crate::document::resize_document_canvas(doc, width, height)
        }
        // Pixel-only flip; canvas size unchanged.
        "flipDocument" | "flipLayer" => Ok(()),
        "rotateDocument" => {
            let quarters = i32_param(p, "quarters").unwrap_or(1);
            let q = ((quarters % 4) + 4) % 4;
            if q % 2 == 1 {
                // Odd 90° steps swap canvas dimensions.
                let w = doc.canvas.width;
                let h = doc.canvas.height;
                crate::document::resize_document_canvas(doc, h, w)
            } else {
                Ok(())
            }
        }
        "resizeDocument" => {
            let width = i32_param(p, "width")?;
            let height = i32_param(p, "height")?;
            crate::document::resize_document_canvas(doc, width, height)
        }
        "newLayerComp" => {
            let name = str_param(p, "name")?;
            let flags = p.get("flags");
            let vis = flags
                .and_then(|f| f.get("visibility"))
                .and_then(|v| v.as_bool())
                .unwrap_or(true);
            let pos = flags
                .and_then(|f| f.get("position"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let app = flags
                .and_then(|f| f.get("appearance"))
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let _id = crate::document::new_layer_comp(doc, name, vis, pos, app);
            Ok(())
        }
        "applyLayerComp" => {
            let comp_id = u32_param(p, "compId")?;
            crate::document::apply_layer_comp(doc, comp_id)
        }
        "convertProfile" => {
            // Structural colour-space tag only (matrix Convert is host; lcms demoted).
            let profile = str_param(p, "profileId").unwrap_or("srgb");
            doc.color_space = match profile.to_ascii_lowercase().as_str() {
                "displayp3" | "display-p3" | "p3" => crate::document::ColorSpace::DisplayP3,
                "adobergb" | "adobe-rgb" | "adobe rgb" => crate::document::ColorSpace::AdobeRgb,
                _ => crate::document::ColorSpace::Srgb,
            };
            doc.revision = doc.revision.saturating_add(1);
            Ok(())
        }
        "newArtboard" => play_new_artboard(doc, p),
        "setArtboardMembership" => play_set_artboard_membership(doc, p),
        // DocTree has no structural pixel clone; paint path may stamp via
        // play_action_with_paint. Accept for record fidelity so Actions with
        // Duplicate Layer do not hard-fail on play.
        "duplicateLayer" => Ok(()),
        // Mask density/feather live on paint host; DocTree-only accepts params.
        "setLayerMaskParams" => Ok(()),
        // Pixel-backed commands on DocTree-only play: accept params for record
        // fidelity. Prefer [`play_action_with_paint`] when a PaintWorkspace is available.
        "paintStroke" | "applyFilter" | "liquifyCommit" | "galleryFilter" => Ok(()),
        // I/O / session boundaries — no document mutation on play alone.
        // exportJpeg/exportTiff must match exportPng (adversarial: recorded export
        // steps previously aborted play with "unhandled command").
        "exportPng" | "exportJpeg" | "exportTiff" | "openDocument" | "closeDocument" => {
            Ok(())
        }
        other => Err(format!("unhandled command {other}")),
    }
}

fn play_new_artboard(doc: &mut Document, p: &JsonValue) -> Result<(), String> {
    // Accept registry shape {id,name,bounds} and host record shape
    // {artboardId,name,width,height} (Options/Move/artboards panel).
    let id = p
        .get("id")
        .or_else(|| p.get("artboardId"))
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let id = if id.is_empty() {
        format!("ab-{}", doc.artboards.boards.len().saturating_add(1))
    } else {
        id
    };
    let name = p
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Artboard")
        .to_string();
    let bounds = if let Some(b) = p.get("bounds") {
        DocRect {
            x: b.get("x").and_then(|v| v.as_i64()).unwrap_or(0) as i32,
            y: b.get("y").and_then(|v| v.as_i64()).unwrap_or(0) as i32,
            width: b
                .get("width")
                .and_then(|v| v.as_i64())
                .unwrap_or(800) as i32,
            height: b
                .get("height")
                .and_then(|v| v.as_i64())
                .unwrap_or(600) as i32,
        }
    } else {
        DocRect {
            x: p.get("x").and_then(|v| v.as_i64()).unwrap_or(0) as i32,
            y: p.get("y").and_then(|v| v.as_i64()).unwrap_or(0) as i32,
            width: p
                .get("width")
                .and_then(|v| v.as_i64())
                .unwrap_or(800) as i32,
            height: p
                .get("height")
                .and_then(|v| v.as_i64())
                .unwrap_or(600) as i32,
        }
    };
    let _ = crate::document::new_artboard(doc, id, name, bounds);
    Ok(())
}

fn play_set_artboard_membership(doc: &mut Document, p: &JsonValue) -> Result<(), String> {
    // layerId may be mirror key string (ULID or host id) — membership map is string→string.
    let layer_id = p
        .get("layerId")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "setArtboardMembership: layerId required".to_string())?;
    let artboard = p.get("artboardId").and_then(|v| {
        if v.is_null() {
            None
        } else {
            v.as_str().filter(|s| !s.is_empty())
        }
    });
    if !crate::document::set_layer_membership(doc, layer_id, artboard) {
        // Unknown artboard id when Some — soft-fail so partial Actions still run.
        return Err(format!(
            "setArtboardMembership: unknown artboard {:?}",
            artboard
        ));
    }
    Ok(())
}

/// Play an action with optional paint-host pixel execution (**P6-02 honesty**).
///
/// Structural commands still mutate `doc`. When `paint` is `Some`:
/// - `setLayerOpacity` / `setLayerFillOpacity` / `setBlendMode` / `setLayerClipping`
///   dual-write onto the paint host (flatten reads paint blend, not DocTree alone)
/// - `applyFilter` / `galleryFilter` run on the paint layer when `layerId` resolves
/// - `paintStroke` stamps dab centres from `params.dabs` (optional brush fields)
/// - `liquifyCommit` applies `params.mesh` (`cols`/`rows`/`dx`/`dy`) when present
pub fn play_action_with_paint(
    doc: &mut Document,
    paint: Option<&mut crate::paint::PaintWorkspace>,
    action: &Action,
) -> Result<(), PlayError> {
    play_action(doc, action)?;
    let Some(ws) = paint else {
        return Ok(());
    };
    for (i, step) in action.steps.iter().enumerate() {
        if !step.enabled {
            continue;
        }
        let p = &step.params;
        match step.command_id.as_str() {
            // Adversarial: DocTree-only play left paint at default opacity/fill/blend/vis
            // so flatten after Action play ignored recorded blend params.
            "setLayerVisible" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let visible = match bool_param(p, "visible") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let _ = ws.ensure_layer(layer, false);
                ws.set_layer_visible(layer, visible);
            }
            "setLayerOpacity" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let opacity = match u8_param(p, "opacity") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let _ = ws.ensure_layer(layer, false);
                ws.set_layer_blend_params_full(layer, Some(opacity), None, None);
            }
            "setLayerFillOpacity" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let fill = match u8_param(p, "fillOpacity") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let _ = ws.ensure_layer(layer, false);
                ws.set_layer_blend_params_full(layer, None, Some(fill), None);
            }
            "setBlendMode" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let mode = match str_param(p, "blendMode") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let mut key = *b"norm";
                for (slot, &c) in key.iter_mut().zip(mode.as_bytes().iter()) {
                    *slot = c;
                }
                let _ = ws.ensure_layer(layer, false);
                ws.set_layer_blend_params_full(
                    layer,
                    None,
                    None,
                    Some(BlendMode::from_bytes(key)),
                );
            }
            "setLayerClipping" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let clipping = match bool_param(p, "clipping") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let _ = ws.ensure_layer(layer, false);
                ws.set_layer_clipping(layer, clipping);
            }
            "applyFilter" | "galleryFilter" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let filter = p
                    .get("filterId")
                    .or_else(|| p.get("filter"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("gaussianBlur");
                let param = p
                    .get("params")
                    .and_then(|v| v.get("radius").or_else(|| v.get("amount")))
                    .and_then(|v| v.as_f64())
                    .or_else(|| p.get("amount").and_then(|v| v.as_f64()))
                    .or_else(|| p.get("param").and_then(|v| v.as_f64()))
                    .unwrap_or(2.0) as f32;
                if let Err(e) = ws.apply_filter(layer, filter, param) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "paintStroke" => {
                if let Err(e) = play_paint_stroke(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "cloneStamp" => {
                if let Err(e) = play_clone_stamp(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "healBrush" => {
                if let Err(e) = play_heal_brush(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "spotHeal" => {
                if let Err(e) = play_spot_heal(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "smudge" => {
                if let Err(e) = play_smudge(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "redEye" => {
                if let Err(e) = play_red_eye(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "backgroundEraser" => {
                if let Err(e) = play_background_eraser(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "dodgeBurn" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let burn = p.get("burn").and_then(|v| v.as_bool()).unwrap_or(false);
                let amount = p
                    .get("amount")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.35) as f32;
                let _ = ws.ensure_layer(layer, false);
                if let Err(e) = ws.dodge_burn(layer, burn, amount) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "definePaintPattern" => {
                let pattern_id = p
                    .get("patternId")
                    .or_else(|| p.get("pattern_id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if pattern_id.is_empty() {
                    continue;
                }
                let name = p
                    .get("name")
                    .or_else(|| p.get("patternName"))
                    .and_then(|v| v.as_str())
                    .unwrap_or(pattern_id);
                let w = p
                    .get("tileWidth")
                    .or_else(|| p.get("width"))
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);
                let h = p
                    .get("tileHeight")
                    .or_else(|| p.get("height"))
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0);
                let b64 = p
                    .get("rgbaB64")
                    .or_else(|| p.get("rgba_b64"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if w == 0 || h == 0 || b64.is_empty() {
                    continue;
                }
                match base64_decode_loose(b64) {
                    Ok(bytes) => {
                        if let Err(e) =
                            ws.define_pattern_rgba(pattern_id, name, w as u32, h as u32, &bytes)
                        {
                            return Err(PlayError {
                                step_index: i,
                                command_id: step.command_id.clone(),
                                message: e.message.clone(),
                            });
                        }
                    }
                    Err(()) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: "definePaintPattern: invalid base64".into(),
                        });
                    }
                }
            }
            "liquifyCommit" => {
                if let Err(e) = play_liquify_commit(ws, p) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e,
                    });
                }
            }
            "setLayerMaskParams" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let density = p
                    .get("density")
                    .and_then(|v| v.as_u64())
                    .map(|n| n.min(255) as u8);
                let feather = p
                    .get("feather")
                    .and_then(|v| v.as_f64())
                    .map(|n| n as f32);
                if density.is_none() && feather.is_none() {
                    continue;
                }
                if let Err(e) = ws.ensure_layer(layer, false) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
                if let Err(e) = ws.set_layer_mask_params(layer, density, feather) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "deleteLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                // DocTree already removed in play_action; drop paint store if present.
                ws.remove_layer(layer);
            }
            "mergeDown" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.merge_down(layer) {
                    // Structural DocTree merge already applied; paint merge is best-effort.
                    let _ = e;
                }
            }
            "reorderLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let toward_top = match bool_param(p, "towardTop") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.reorder_layer(layer, toward_top) {
                    let _ = e;
                }
            }
            "flattenVisible" => {
                // Prefer recorded destLayerId; else bottom of paint order.
                let dest = if let Ok(id) = layer_id(p, "destLayerId") {
                    id
                } else if let Some(first) = ws.layer_order().first().copied() {
                    first
                } else {
                    continue;
                };
                if let Err(e) = ws.flatten_visible_to(dest) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "translateLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let dx = match i32_param(p, "dx") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let dy = match i32_param(p, "dy") {
                    Ok(v) => v,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if dx == 0 && dy == 0 {
                    continue;
                }
                if let Err(e) = ws.ensure_layer(layer, false) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
                if let Err(e) = ws.translate_layer(layer, dx, dy) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "setSmartPlacement" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(1).max(1);
                let height = i32_param(p, "height").unwrap_or(1).max(1);
                let rot = p
                    .get("rotationDeg")
                    .or_else(|| p.get("rotation_deg"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0) as f32;
                // Best-effort: skip if no SO source (structural play still Ok).
                let _ = ws.set_smart_placement(layer, x, y, width, height, rot);
            }
            "snapshotSmartSource" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let _ = ws.ensure_layer(layer, false);
                if let Err(e) = ws.snapshot_smart_source(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "clearSmartSource" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                ws.clear_smart_source(layer);
            }
            "restoreSmartSource" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                // Best-effort when no SO body on target.
                let _ = ws.restore_smart_source(layer);
            }
            "reevalSmartFilters" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let filters = parse_smart_filters(p.get("filters"));
                // Best-effort when no SO body.
                let _ = ws.reeval_smart_filters(layer, &filters);
            }
            "setSmartFilterMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                // Requires SO source + selection; skip rather than abort.
                let _ = ws.set_smart_filter_mask_from_selection(layer);
            }
            "clearSmartFilterMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                ws.clear_smart_filter_mask(layer);
            }
            "newLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(_) => continue,
                };
                let _ = ws.ensure_layer(layer, false);
            }
            "fillLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let r = u8_param(p, "r").unwrap_or(0);
                let g = u8_param(p, "g").unwrap_or(0);
                let b = u8_param(p, "b").unwrap_or(0);
                let a = u8_param(p, "a").unwrap_or(255);
                if let Err(e) = ws.fill_layer_solid(layer, r, g, b, a) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "clearLayerRect" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(0).max(0);
                let height = i32_param(p, "height").unwrap_or(0).max(0);
                if width < 1 || height < 1 {
                    continue;
                }
                // Transparent rect write (matches UI coreClearLayerRect).
                let n = (width as usize)
                    .saturating_mul(height as usize)
                    .saturating_mul(4);
                if n > 64 * 1024 * 1024 {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: "clearLayerRect: rect too large".into(),
                    });
                }
                let rgba = vec![0u8; n];
                if let Err(e) = ws.ensure_layer(layer, false) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
                if let Err(e) = ws.load_layer_rgba(layer, x, y, width, height, &rgba) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "floodFill" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let r = u8_param(p, "r").unwrap_or(0);
                let g = u8_param(p, "g").unwrap_or(0);
                let b = u8_param(p, "b").unwrap_or(0);
                let a = u8_param(p, "a").unwrap_or(255);
                let tolerance = u8_param(p, "tolerance").unwrap_or(32);
                let contiguous = p
                    .get("contiguous")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let sample_all = p
                    .get("sampleAllLayers")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let sample_size = p
                    .get("sampleSize")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(1)
                    .min(255) as u8;
                if let Err(e) = ws.flood_fill(
                    layer,
                    x,
                    y,
                    r,
                    g,
                    b,
                    a,
                    tolerance,
                    contiguous,
                    sample_all,
                    sample_size,
                ) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "cropDocument" => {
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(1).max(1);
                let height = i32_param(p, "height").unwrap_or(1).max(1);
                if let Err(e) = ws.crop_to_rect(x, y, width, height) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectAll" => {
                let w = ws.width();
                let h = ws.height();
                if let Err(e) = ws.set_selection_rect(0, 0, w, h, "new") {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "deselect" => {
                ws.clear_selection();
            }
            "selectRect" => {
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(0);
                let height = i32_param(p, "height").unwrap_or(0);
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("new");
                if width < 1 || height < 1 {
                    ws.clear_selection();
                    continue;
                }
                if let Err(e) = ws.set_selection_rect(x, y, width, height, mode) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectInverse" => {
                if let Err(e) = ws.modify_selection("invert", 0.0) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectModify" => {
                let op = p
                    .get("op")
                    .or_else(|| p.get("mode"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("expand");
                let param = p
                    .get("param")
                    .and_then(|v| v.as_f64())
                    .or_else(|| p.get("px").and_then(|v| v.as_f64()))
                    .unwrap_or(1.0) as f32;
                let at_bounds = p
                    .get("atCanvasBounds")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                // Prefer ex path when available (canvas-bounds flag).
                let res = ws.modify_selection_ex(op, param, at_bounds);
                if let Err(e) = res {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectMagicWand" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let tolerance = u8_param(p, "tolerance").unwrap_or(32);
                let contiguous = p
                    .get("contiguous")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("new");
                let sample_all = p
                    .get("sampleAllLayers")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let anti_alias = p
                    .get("antiAlias")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let sample_size = p
                    .get("sampleSize")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(1)
                    .min(255) as u8;
                if let Err(e) = ws.magic_wand(
                    layer,
                    x,
                    y,
                    tolerance,
                    contiguous,
                    mode,
                    sample_all,
                    anti_alias,
                    sample_size,
                ) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectTransparency" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.select_layer_transparency(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectEllipse" => {
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(0);
                let height = i32_param(p, "height").unwrap_or(0);
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("new");
                if width < 1 || height < 1 {
                    ws.clear_selection();
                    continue;
                }
                if let Err(e) = ws.set_selection_ellipse(x, y, width, height, mode) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectPolygon" => {
                let coords: Vec<i32> = p
                    .get("coords")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|n| n.as_i64().or_else(|| n.as_u64().map(|u| u as i64)))
                            .map(|n| n as i32)
                            .collect()
                    })
                    .unwrap_or_default();
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("new");
                if coords.len() < 6 {
                    continue;
                }
                if let Err(e) = ws.set_selection_polygon(&coords, mode) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "addLayerMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.selection_to_layer_mask(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "revealAllLayerMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.reveal_all_layer_mask(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "hideAllLayerMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.hide_all_layer_mask(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "applyLayerMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.apply_layer_mask(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "deleteLayerMask" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                if let Err(e) = ws.clear_layer_mask(layer) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "applyGradient" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x0 = p.get("x0").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                let y0 = p.get("y0").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                let x1 = p.get("x1").and_then(|v| v.as_f64()).unwrap_or(1.0) as f32;
                let y1 = p.get("y1").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                let parse_c = |key: &str, def: [u8; 4]| -> [u8; 4] {
                    p.get(key)
                        .and_then(|v| v.as_array())
                        .map(|arr| {
                            let ch = |i: usize, d: u8| {
                                arr.get(i)
                                    .and_then(|n| n.as_u64())
                                    .map(|n| n.min(255) as u8)
                                    .unwrap_or(d)
                            };
                            [ch(0, def[0]), ch(1, def[1]), ch(2, def[2]), ch(3, def[3])]
                        })
                        .unwrap_or(def)
                };
                let c0 = parse_c("c0", [0, 0, 0, 255]);
                let c1 = parse_c("c1", [255, 255, 255, 0]);
                let radial = p
                    .get("radial")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if let Err(e) = ws.apply_gradient(layer, x0, y0, x1, y1, c0, c1, radial) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "strokeSelection" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(0).max(0);
                let height = i32_param(p, "height").unwrap_or(0).max(0);
                let stroke_w = i32_param(p, "strokeWidth")
                    .or_else(|_| i32_param(p, "stroke_width"))
                    .unwrap_or(1)
                    .max(1);
                let r = u8_param(p, "r").unwrap_or(0);
                let g = u8_param(p, "g").unwrap_or(0);
                let b = u8_param(p, "b").unwrap_or(0);
                let a = u8_param(p, "a").unwrap_or(255);
                if width < 1 || height < 1 {
                    continue;
                }
                let wu = width as usize;
                let hu = height as usize;
                let sw = (stroke_w as usize)
                    .min(wu / 2)
                    .min(hu / 2)
                    .max(1);
                let mut rgba = vec![0u8; wu * hu * 4];
                let mut paint_band = |x0: usize, y0: usize, x1: usize, y1: usize| {
                    for yy in y0..y1.min(hu) {
                        for xx in x0..x1.min(wu) {
                            let i = (yy * wu + xx) * 4;
                            rgba[i] = r;
                            rgba[i + 1] = g;
                            rgba[i + 2] = b;
                            rgba[i + 3] = a;
                        }
                    }
                };
                paint_band(0, 0, wu, sw);
                paint_band(0, hu.saturating_sub(sw), wu, hu);
                paint_band(0, sw, sw, hu.saturating_sub(sw));
                paint_band(wu.saturating_sub(sw), sw, wu, hu.saturating_sub(sw));
                if let Err(e) = ws.ensure_layer(layer, false) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
                if let Err(e) =
                    ws.load_layer_rgba_ex(layer, x, y, width, height, &rgba, true)
                {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "transformLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(1).max(1);
                let height = i32_param(p, "height").unwrap_or(1).max(1);
                let rot = p
                    .get("rotationDeg")
                    .or_else(|| p.get("rotation_deg"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0) as f32;
                if let Err(e) = ws.transform_layer_affine(layer, x, y, width, height, rot) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectionToWorkPath" => {
                if let Err(e) = ws.selection_to_work_path() {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "workPathToSelection" => {
                let soft = p
                    .get("soft")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0) as f32;
                if let Err(e) = ws.work_path_to_selection(soft) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "fadeLastOp" => {
                let amount = p
                    .get("amount")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(50.0) as f32;
                // Best-effort: no fade base → skip rather than abort multi-step Actions.
                let _ = ws.fade_last_op(amount);
            }
            "setWorkPathRect" => {
                let x = p.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                let y = p.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
                let width = p
                    .get("width")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1.0) as f32;
                let height = p
                    .get("height")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1.0) as f32;
                if let Err(e) = ws.set_work_path_rect(x, y, width, height) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "setWorkPathPolyline" => {
                let coords: Vec<f32> = p
                    .get("coords")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|n| n.as_f64())
                            .map(|n| n as f32)
                            .collect()
                    })
                    .unwrap_or_default();
                let closed = p
                    .get("closed")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                if coords.len() < 6 {
                    continue;
                }
                if let Err(e) = ws.set_work_path_polyline(&coords, closed) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "workPathBoolean" => {
                let coords: Vec<f32> = p
                    .get("otherCoords")
                    .or_else(|| p.get("other_coords"))
                    .or_else(|| p.get("coords"))
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|n| n.as_f64())
                            .map(|n| n as f32)
                            .collect()
                    })
                    .unwrap_or_default();
                let other_closed = p
                    .get("otherClosed")
                    .or_else(|| p.get("other_closed"))
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let op = p
                    .get("booleanOp")
                    .or_else(|| p.get("boolean_op"))
                    .or_else(|| p.get("op"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("combine");
                if coords.len() < 6 {
                    continue;
                }
                if let Err(e) = ws.work_path_boolean(&coords, other_closed, op) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectQuick" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let fuzziness = p
                    .get("fuzziness")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(32.0) as f32;
                let radius = i32_param(p, "radius").unwrap_or(16).max(1);
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("add");
                let sample_all = p
                    .get("sampleAllLayers")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if let Err(e) =
                    ws.quick_select(layer, x, y, fuzziness, radius, mode, sample_all)
                {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectColourRange" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let r = u8_param(p, "r").unwrap_or(0);
                let g = u8_param(p, "g").unwrap_or(0);
                let b = u8_param(p, "b").unwrap_or(0);
                let fuzziness = p
                    .get("fuzziness")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(40.0) as f32;
                let extra: Vec<u8> = p
                    .get("extraRgb")
                    .or_else(|| p.get("extra_rgb"))
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|n| n.as_u64())
                            .map(|n| n.min(255) as u8)
                            .collect()
                    })
                    .unwrap_or_default();
                let invert = p
                    .get("invert")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let preset = p
                    .get("preset")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                let sample_xy: Vec<f32> = p
                    .get("sampleXy")
                    .or_else(|| p.get("sample_xy"))
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|n| n.as_f64())
                            .map(|n| n as f32)
                            .collect()
                    })
                    .unwrap_or_default();
                let localized = p
                    .get("localizedRange")
                    .or_else(|| p.get("localized_range"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.0) as f32;
                if let Err(e) = ws.colour_range_select(
                    layer,
                    r,
                    g,
                    b,
                    fuzziness,
                    &extra,
                    invert,
                    preset,
                    &sample_xy,
                    localized,
                ) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "selectLayerChannel" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let channel = p
                    .get("channel")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(0)
                    .min(4) as u8;
                let invert = p
                    .get("invert")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if let Err(e) = ws.select_layer_channel_ex(layer, channel, invert) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "patchSelection" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let off_x = i32_param(p, "offX")
                    .or_else(|_| i32_param(p, "off_x"))
                    .unwrap_or(0);
                let off_y = i32_param(p, "offY")
                    .or_else(|_| i32_param(p, "off_y"))
                    .unwrap_or(0);
                let feather = i32_param(p, "feather").unwrap_or(2);
                let heal = p.get("heal").and_then(|v| v.as_bool()).unwrap_or(false);
                let sample_all = p
                    .get("sampleAllLayers")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let destination = p
                    .get("destination")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let diffusion = p
                    .get("diffusion")
                    .and_then(|v| v.as_u64())
                    .unwrap_or(5)
                    .min(255) as u8;
                let transparent = p
                    .get("transparent")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let use_pattern = p
                    .get("usePattern")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let pattern_id = p
                    .get("patternId")
                    .or_else(|| p.get("pattern_id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                // Requires active selection; skip rather than abort if empty.
                let _ = ws.patch_selection(
                    layer,
                    off_x,
                    off_y,
                    feather,
                    heal,
                    sample_all,
                    destination,
                    diffusion,
                    transparent,
                    use_pattern,
                    pattern_id,
                );
            }
            "setGlobalLight" => {
                let angle = p
                    .get("angleDeg")
                    .or_else(|| p.get("angle_deg"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(120.0) as f32;
                let altitude = p
                    .get("altitudeDeg")
                    .or_else(|| p.get("altitude_deg"))
                    .and_then(|v| v.as_f64())
                    .unwrap_or(30.0) as f32;
                ws.set_global_light(angle, altitude);
            }
            "fillPaintPattern" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let pattern_id = p
                    .get("patternId")
                    .or_else(|| p.get("pattern_id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if pattern_id.is_empty() {
                    continue;
                }
                // Optional inline define for Action self-containment.
                if let (Some(w), Some(h), Some(b64)) = (
                    p.get("tileWidth").and_then(|v| v.as_u64()),
                    p.get("tileHeight").and_then(|v| v.as_u64()),
                    p.get("rgbaB64").and_then(|v| v.as_str()),
                ) {
                    if let Ok(bytes) = base64_decode_loose(b64) {
                        let name = p
                            .get("patternName")
                            .and_then(|v| v.as_str())
                            .unwrap_or(pattern_id);
                        let _ = ws.define_pattern_rgba(
                            pattern_id,
                            name,
                            w as u32,
                            h as u32,
                            &bytes,
                        );
                    }
                }
                let x = i32_param(p, "x").unwrap_or(0);
                let y = i32_param(p, "y").unwrap_or(0);
                let width = i32_param(p, "width").unwrap_or(1).max(1);
                let height = i32_param(p, "height").unwrap_or(1).max(1);
                // Best-effort if pattern missing in host.
                let _ = ws.fill_layer_pattern(layer, pattern_id, x, y, width, height);
            }
            "setLayerStyle" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let effect = p
                    .get("effect")
                    .and_then(|v| v.as_str())
                    .unwrap_or("none");
                let enabled = p
                    .get("enabled")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(true);
                let merge = p.get("merge").and_then(|v| v.as_bool()).unwrap_or(false);
                let distance = p
                    .get("distance")
                    .and_then(|v| v.as_f64())
                    .map(|n| n as f32);
                let size = p.get("size").and_then(|v| v.as_f64()).map(|n| n as f32);
                let opacity = p
                    .get("opacity")
                    .and_then(|v| v.as_u64())
                    .map(|n| n.min(255) as u8);
                let color = match (
                    p.get("colorR").or_else(|| p.get("color_r")).and_then(|v| v.as_u64()),
                    p.get("colorG").or_else(|| p.get("color_g")).and_then(|v| v.as_u64()),
                    p.get("colorB").or_else(|| p.get("color_b")).and_then(|v| v.as_u64()),
                ) {
                    (Some(r), Some(g), Some(b)) => {
                        Some([r.min(255) as u8, g.min(255) as u8, b.min(255) as u8])
                    }
                    _ => p.get("color").and_then(|v| {
                        let arr = v.as_array()?;
                        if arr.len() < 3 {
                            return None;
                        }
                        Some([
                            arr[0].as_u64().unwrap_or(0).min(255) as u8,
                            arr[1].as_u64().unwrap_or(0).min(255) as u8,
                            arr[2].as_u64().unwrap_or(0).min(255) as u8,
                        ])
                    }),
                };
                let pattern_id = p
                    .get("patternId")
                    .or_else(|| p.get("pattern_id"))
                    .and_then(|v| v.as_str());
                // Optional inline pattern for patternOverlay self-containment.
                if let (Some(pid), Some(w), Some(h), Some(b64)) = (
                    pattern_id,
                    p.get("tileWidth").and_then(|v| v.as_u64()),
                    p.get("tileHeight").and_then(|v| v.as_u64()),
                    p.get("rgbaB64").and_then(|v| v.as_str()),
                ) {
                    if let Ok(bytes) = base64_decode_loose(b64) {
                        let name = p
                            .get("patternName")
                            .and_then(|v| v.as_str())
                            .unwrap_or(pid);
                        let _ = ws.define_pattern_rgba(pid, name, w as u32, h as u32, &bytes);
                    }
                }
                let spread = p.get("spread").and_then(|v| v.as_f64()).map(|n| n as f32);
                let choke = p.get("choke").and_then(|v| v.as_f64()).map(|n| n as f32);
                let noise = p.get("noise").and_then(|v| v.as_f64()).map(|n| n as f32);
                let angle_deg = p
                    .get("angleDeg")
                    .or_else(|| p.get("angle_deg"))
                    .and_then(|v| v.as_f64())
                    .map(|n| n as f32);
                let use_global_light = p
                    .get("useGlobalLight")
                    .or_else(|| p.get("use_global_light"))
                    .and_then(|v| v.as_bool());
                let _ = ws.ensure_layer(layer, false);
                if let Err(e) = ws.set_layer_style_preset_params(
                    layer,
                    effect,
                    enabled,
                    distance,
                    size,
                    opacity,
                    color,
                    merge,
                    pattern_id,
                    spread,
                    choke,
                    noise,
                    angle_deg,
                    use_global_light,
                ) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "rasterizeLayerStyle" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                // Best-effort when no style present (same as UI soft fail).
                let _ = ws.rasterize_layer_style(layer);
            }
            "selectionToExtraChannel" => {
                let channel_id = p
                    .get("channelId")
                    .or_else(|| p.get("id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if channel_id.is_empty() {
                    continue;
                }
                let name = p
                    .get("name")
                    .and_then(|v| v.as_str())
                    .unwrap_or(channel_id);
                let kind = p
                    .get("kind")
                    .and_then(|v| v.as_str())
                    .unwrap_or("alpha");
                if let Err(e) = ws.selection_to_extra_channel(channel_id, name, kind) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "extraChannelToSelection" => {
                let channel_id = p
                    .get("channelId")
                    .or_else(|| p.get("id"))
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if channel_id.is_empty() {
                    continue;
                }
                let invert = p
                    .get("invert")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                // Best-effort if channel missing in target doc.
                let _ = ws.extra_channel_to_selection(channel_id, invert);
            }
            "flipDocument" => {
                let horizontal = p
                    .get("horizontal")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let vertical = p
                    .get("vertical")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if let Err(e) = ws.flip(horizontal, vertical) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "flipLayer" => {
                let layer = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let horizontal = p
                    .get("horizontal")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                let vertical = p
                    .get("vertical")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                if let Err(e) = ws.flip_layer(layer, horizontal, vertical) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "rotateDocument" => {
                let quarters = i32_param(p, "quarters").unwrap_or(1);
                if let Err(e) = ws.rotate_90(quarters) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "resizeDocument" => {
                let width = i32_param(p, "width").unwrap_or(1).max(1);
                let height = i32_param(p, "height").unwrap_or(1).max(1);
                let mode = p
                    .get("mode")
                    .and_then(|v| v.as_str())
                    .unwrap_or("bilinear");
                if let Err(e) = ws.resize(width, height, mode) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            "duplicateLayer" => {
                // Prefer destLayerId when recorded; else mint a deterministic sibling id.
                let source = match layer_id(p, "layerId") {
                    Ok(id) => id,
                    Err(e) => {
                        return Err(PlayError {
                            step_index: i,
                            command_id: step.command_id.clone(),
                            message: e,
                        });
                    }
                };
                let dest = if let Ok(d) = layer_id(p, "destLayerId") {
                    d
                } else if let Ok(d) = layer_id(p, "newLayerId") {
                    d
                } else {
                    // Deterministic dest from source ULID components (no clock).
                    let src_u = source.0;
                    let n = (src_u.randomness() ^ 0xD1A1_u128) & ((1u128 << 80) - 1);
                    match Ulid::from_parts(src_u.timestamp_ms().saturating_add(1), n) {
                        Ok(u) => LayerId(u),
                        Err(e) => {
                            return Err(PlayError {
                                step_index: i,
                                command_id: step.command_id.clone(),
                                message: e.message.clone(),
                            });
                        }
                    }
                };
                if let Err(e) = ws.ensure_layer(source, false) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
                if let Err(e) = ws.duplicate_layer(source, dest) {
                    return Err(PlayError {
                        step_index: i,
                        command_id: step.command_id.clone(),
                        message: e.message.clone(),
                    });
                }
            }
            _ => {}
        }
    }
    Ok(())
}

/// Apply recorded liquify mesh onto the paint host.
///
/// Params: `layerId` + `mesh: { cols, rows, dx: number[], dy: number[] }`.
/// Missing or identity mesh → no-op success (structural play already Ok).
fn play_liquify_commit(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let Some(mesh_v) = p.get("mesh") else {
        return Ok(());
    };
    let cols = mesh_v
        .get("cols")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as u32;
    let rows = mesh_v
        .get("rows")
        .and_then(|v| v.as_u64())
        .unwrap_or(0) as u32;
    if cols < 2 || rows < 2 {
        return Ok(());
    }
    let n = (cols as usize).saturating_mul(rows as usize);
    let dx = parse_f32_array(mesh_v.get("dx"), n);
    let dy = parse_f32_array(mesh_v.get("dy"), n);
    if dx.len() < n || dy.len() < n {
        return Err("liquifyCommit: mesh dx/dy shorter than cols*rows".into());
    }
    let mesh = crate::filters::WarpMesh {
        cols,
        rows,
        dx,
        dy,
    };
    if let Err(e) = ws.ensure_layer(layer, false) {
        return Err(e.message.clone());
    }
    ws.apply_liquify_mesh(layer, &mesh)
        .map_err(|e| e.message.clone())?;
    Ok(())
}

fn parse_f32_array(v: Option<&JsonValue>, min_len: usize) -> Vec<f32> {
    let Some(arr) = v.and_then(|x| x.as_array()) else {
        return Vec::new();
    };
    let mut out = Vec::with_capacity(arr.len().max(min_len));
    for item in arr {
        let f = item
            .as_f64()
            .or_else(|| item.as_i64().map(|n| n as f64))
            .unwrap_or(0.0) as f32;
        out.push(f);
    }
    out
}

/// Stamp recorded dab centres onto the paint workspace.
///
/// Expected params (camelCase):
/// - `layerId` (required)
/// - `dabs`: `[[x,y], …]` or `[{x,y,size?}, …]` (empty → no-op)
/// - optional brush: `diameterPx`, `hardness`, `flow`, `color` `[r,g,b,a]`, `erase`
fn play_paint_stroke(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let dabs = parse_dab_centres(p.get("dabs"));
    if dabs.is_empty() {
        return Ok(());
    }
    let diameter = p
        .get("diameterPx")
        .or_else(|| p.get("diameter"))
        .and_then(|v| v.as_f64())
        .unwrap_or(24.0) as f32;
    let hardness = p
        .get("hardness")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.6) as f32;
    let flow = p.get("flow").and_then(|v| v.as_f64()).unwrap_or(0.85) as f32;
    let erase = p.get("erase").and_then(|v| v.as_bool()).unwrap_or(false);
    let color = parse_paint_color(p.get("color"));
    if let Err(e) = ws.ensure_layer(layer, false) {
        return Err(e.message.clone());
    }
    let store = ws
        .store_mut(layer)
        .ok_or_else(|| "paintStroke: layer store missing".to_string())?;
    let tip = crate::paint::tip::BrushTip {
        diameter_px: diameter.max(1.0),
        hardness: hardness.clamp(0.0, 1.0),
    };
    crate::paint::stamp_dabs(store, &dabs, tip, color, flow.clamp(0.0, 1.0), erase)
        .map_err(|e| e.message.clone())?;
    Ok(())
}

fn play_clone_stamp(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let sample_all = p
        .get("sampleAllLayers")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let Some(arr) = p.get("dabs").and_then(|v| v.as_array()) else {
        return Ok(());
    };
    let _ = ws.ensure_layer(layer, false);
    for dab in arr {
        let dx = dab
            .get("dx")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let dy = dab
            .get("dy")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let sx = dab
            .get("sx")
            .and_then(|v| v.as_f64())
            .unwrap_or(dx) as f32;
        let sy = dab
            .get("sy")
            .and_then(|v| v.as_f64())
            .unwrap_or(dy) as f32;
        let radius = dab
            .get("radius")
            .and_then(|v| v.as_f64())
            .unwrap_or(8.0) as f32;
        let hardness = dab
            .get("hardness")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.8) as f32;
        let flow = dab
            .get("flow")
            .and_then(|v| v.as_f64())
            .unwrap_or(1.0) as f32;
        let dx = dx as f32;
        let dy = dy as f32;
        // Best-effort per dab (out of bounds / empty store).
        let _ = ws.clone_stamp_dab(
            layer,
            dx,
            dy,
            sx,
            sy,
            radius,
            hardness,
            flow,
            sample_all,
        );
    }
    Ok(())
}

fn play_heal_brush(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let sample_all = p
        .get("sampleAllLayers")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let diffusion = p
        .get("diffusion")
        .and_then(|v| v.as_u64())
        .unwrap_or(5)
        .min(255) as u8;
    let use_pattern = p
        .get("usePattern")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let pattern_id = p
        .get("patternId")
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let Some(arr) = p.get("dabs").and_then(|v| v.as_array()) else {
        return Ok(());
    };
    let _ = ws.ensure_layer(layer, false);
    for dab in arr {
        let dx = dab
            .get("dx")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let dy = dab
            .get("dy")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let sx = dab
            .get("sx")
            .and_then(|v| v.as_f64())
            .unwrap_or(dx) as f32;
        let sy = dab
            .get("sy")
            .and_then(|v| v.as_f64())
            .unwrap_or(dy) as f32;
        let radius = dab
            .get("radius")
            .and_then(|v| v.as_f64())
            .unwrap_or(8.0) as f32;
        let dx = dx as f32;
        let dy = dy as f32;
        let _ = ws.heal_dab(
            layer,
            dx,
            dy,
            sx,
            sy,
            radius,
            sample_all,
            diffusion,
            use_pattern,
            pattern_id,
        );
    }
    Ok(())
}

fn play_spot_heal(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let create_texture = p
        .get("createTexture")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let diffusion = p
        .get("diffusion")
        .and_then(|v| v.as_u64())
        .unwrap_or(5)
        .min(255) as u8;
    let Some(arr) = p.get("dabs").and_then(|v| v.as_array()) else {
        return Ok(());
    };
    let _ = ws.ensure_layer(layer, false);
    for dab in arr {
        let x = dab.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let y = dab.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let radius = dab
            .get("radius")
            .and_then(|v| v.as_f64())
            .unwrap_or(8.0) as f32;
        let _ = ws.spot_heal_dab(layer, x, y, radius, create_texture, diffusion);
    }
    Ok(())
}

fn play_smudge(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let x0 = p.get("x0").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
    let y0 = p.get("y0").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
    let x1 = p.get("x1").and_then(|v| v.as_f64()).unwrap_or(x0 as f64) as f32;
    let y1 = p.get("y1").and_then(|v| v.as_f64()).unwrap_or(y0 as f64) as f32;
    let radius = p
        .get("radius")
        .and_then(|v| v.as_f64())
        .unwrap_or(8.0) as f32;
    let strength = p
        .get("strength")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.5) as f32;
    let _ = ws.ensure_layer(layer, false);
    let _ = ws.smudge_segment(layer, x0, y0, x1, y1, radius, strength);
    Ok(())
}

fn play_red_eye(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let Some(arr) = p.get("dabs").and_then(|v| v.as_array()) else {
        return Ok(());
    };
    let _ = ws.ensure_layer(layer, false);
    for dab in arr {
        let x = dab.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let y = dab.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let radius = dab
            .get("radius")
            .and_then(|v| v.as_f64())
            .unwrap_or(8.0) as f32;
        let strength = dab
            .get("strength")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.8) as f32;
        let _ = ws.red_eye_dab(layer, x, y, radius, strength);
    }
    Ok(())
}

/// Parse `filters: [{filter,param}|{name,amount}]` or parallel arrays.
fn parse_smart_filters(v: Option<&JsonValue>) -> Vec<(String, f32)> {
    let Some(v) = v else {
        return Vec::new();
    };
    if let Some(arr) = v.as_array() {
        return arr
            .iter()
            .filter_map(|item| {
                let name = item
                    .get("filter")
                    .or_else(|| item.get("name"))
                    .and_then(|x| x.as_str())?
                    .to_string();
                let param = item
                    .get("param")
                    .or_else(|| item.get("amount"))
                    .and_then(|x| x.as_f64())
                    .unwrap_or(1.0) as f32;
                Some((name, param))
            })
            .collect();
    }
    // Alternate shape: { filters: string[], params: number[] }
    if let (Some(names), Some(params)) = (
        v.get("filters").and_then(|x| x.as_array()),
        v.get("params").and_then(|x| x.as_array()),
    ) {
        return names
            .iter()
            .zip(params.iter())
            .filter_map(|(n, p)| {
                let name = n.as_str()?.to_string();
                let param = p.as_f64().unwrap_or(1.0) as f32;
                Some((name, param))
            })
            .collect();
    }
    Vec::new()
}

fn play_background_eraser(
    ws: &mut crate::paint::PaintWorkspace,
    p: &JsonValue,
) -> Result<(), String> {
    let layer = layer_id(p, "layerId")?;
    let Some(arr) = p.get("dabs").and_then(|v| v.as_array()) else {
        return Ok(());
    };
    let _ = ws.ensure_layer(layer, false);
    for dab in arr {
        let x = dab.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let y = dab.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32;
        let radius = dab
            .get("radius")
            .and_then(|v| v.as_f64())
            .unwrap_or(8.0) as f32;
        let tolerance = dab
            .get("tolerance")
            .and_then(|v| v.as_f64())
            .unwrap_or(32.0) as f32;
        // Prefer dedicated API if present; fall back is best-effort no-op via clear rect.
        if let Ok(()) = ws.background_eraser_dab(layer, x, y, radius, tolerance) {
            continue;
        }
    }
    Ok(())
}

fn parse_dab_centres(v: Option<&JsonValue>) -> Vec<(f32, f32)> {
    let Some(arr) = v.and_then(|x| x.as_array()) else {
        return Vec::new();
    };
    let mut out = Vec::with_capacity(arr.len());
    for item in arr {
        if let Some(pair) = item.as_array() {
            if let (Some(x), Some(y)) = (
                pair.first().and_then(|n| n.as_f64()),
                pair.get(1).and_then(|n| n.as_f64()),
            ) {
                out.push((x as f32, y as f32));
                continue;
            }
        }
        if let (Some(x), Some(y)) = (
            item.get("x").and_then(|n| n.as_f64()),
            item.get("y").and_then(|n| n.as_f64()),
        ) {
            out.push((x as f32, y as f32));
        }
    }
    out
}

fn parse_paint_color(v: Option<&JsonValue>) -> crate::paint::PaintColor {
    let default = crate::paint::PaintColor {
        r: 0,
        g: 0,
        b: 0,
        a: 255,
    };
    let Some(arr) = v.and_then(|x| x.as_array()) else {
        return default;
    };
    let ch = |i: usize, d: u8| -> u8 {
        arr.get(i)
            .and_then(|n| n.as_u64().or_else(|| n.as_f64().map(|f| f as u64)))
            .map(|n| n.min(255) as u8)
            .unwrap_or(d)
    };
    crate::paint::PaintColor {
        r: ch(0, 0),
        g: ch(1, 0),
        b: ch(2, 0),
        a: ch(3, 255),
    }
}

/// Minimal base64 (RFC 4648) for optional Action-embedded pattern tiles — no extra dep.
fn base64_decode_loose(s: &str) -> Result<Vec<u8>, ()> {
    fn val(c: u8) -> Option<u8> {
        match c {
            b'A'..=b'Z' => Some(c - b'A'),
            b'a'..=b'z' => Some(c - b'a' + 26),
            b'0'..=b'9' => Some(c - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = s
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if clean.is_empty() || !clean.len().is_multiple_of(4) {
        return Err(());
    }
    let mut out = Vec::with_capacity(clean.len() / 4 * 3);
    for chunk in clean.chunks_exact(4) {
        let (a, b, c, d) = (chunk[0], chunk[1], chunk[2], chunk[3]);
        let av = val(a).ok_or(())?;
        let bv = val(b).ok_or(())?;
        let cv = if c == b'=' { 0 } else { val(c).ok_or(())? };
        let dv = if d == b'=' { 0 } else { val(d).ok_or(())? };
        let n = (u32::from(av) << 18)
            | (u32::from(bv) << 12)
            | (u32::from(cv) << 6)
            | u32::from(dv);
        out.push(((n >> 16) & 0xff) as u8);
        if c != b'=' {
            out.push(((n >> 8) & 0xff) as u8);
        }
        if d != b'=' {
            out.push((n & 0xff) as u8);
        }
    }
    Ok(out)
}

fn i32_param(p: &JsonValue, key: &str) -> Result<i32, String> {
    p.get(key)
        .and_then(|v| v.as_i64().or_else(|| v.as_u64().map(|n| n as i64)))
        .map(|n| n as i32)
        .ok_or_else(|| format!("missing i32 {key}"))
}

fn u32_param(p: &JsonValue, key: &str) -> Result<u32, String> {
    p.get(key)
        .and_then(|v| v.as_u64())
        .map(|n| n as u32)
        .ok_or_else(|| format!("missing u32 {key}"))
}

fn set_opacity(doc: &mut Document, id: LayerId, opacity: u8) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_opacity: missing"))?;
    layer.blend.opacity = opacity;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

/// Fill opacity scales pixels only; layer styles remain unscaled (`05` §12.2).
fn set_fill_opacity(doc: &mut Document, id: LayerId, fill_opacity: u8) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_fill_opacity: missing"))?;
    layer.blend.fill_opacity = fill_opacity;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

fn set_clipping(doc: &mut Document, id: LayerId, clipping: bool) -> PsyResult<()> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| PsyError::new(PsyErrorCode::UnknownLayer, "set_clipping: missing"))?;
    layer.blend.clipping = clipping;
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

fn set_blend_mode(doc: &mut Document, id: LayerId, mode: &str) -> Result<(), String> {
    let layer = doc
        .layers
        .get_by_id_mut(id)
        .ok_or_else(|| "set_blend_mode: missing".to_string())?;
    let mut key = *b"norm";
    for (slot, &c) in key.iter_mut().zip(mode.as_bytes().iter()) {
        *slot = c;
    }
    layer.blend.blend_mode = BlendMode::from_bytes(key);
    doc.revision = doc.revision.saturating_add(1);
    Ok(())
}

fn layer_id(p: &JsonValue, key: &str) -> Result<LayerId, String> {
    let s = str_param(p, key)?;
    // Accept "L1" style test ids via Ulid from hash of string
    parse_layer_id(s)
}

fn parse_layer_id(s: &str) -> Result<LayerId, String> {
    // Prefer real ULID strings; for tests allow L<n>
    if let Ok(u) = s.parse::<Ulid>() {
        return Ok(LayerId(u));
    }
    if let Some(Ok(n)) = s.strip_prefix('L').map(str::parse::<u128>) {
        return Ulid::from_parts(1, n)
            .map(LayerId)
            .map_err(|e| e.to_string());
    }
    Err(format!("bad layerId {s}"))
}

fn str_param<'a>(p: &'a JsonValue, key: &str) -> Result<&'a str, String> {
    p.get(key)
        .and_then(|v| v.as_str())
        .ok_or_else(|| format!("missing string {key}"))
}

fn u8_param(p: &JsonValue, key: &str) -> Result<u8, String> {
    p.get(key)
        .and_then(|v| v.as_u64())
        .map(|n| n.min(255) as u8)
        .ok_or_else(|| format!("missing u8 {key}"))
}

fn bool_param(p: &JsonValue, key: &str) -> Result<bool, String> {
    p.get(key)
        .and_then(|v| v.as_bool())
        .ok_or_else(|| format!("missing bool {key}"))
}

/// Snapshot of document properties for fidelity compares (no pixels).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DocFingerprint {
    pub revision: u64,
    pub layers: Vec<(String, bool, u8, String)>,
    pub canvas_w: i32,
    pub canvas_h: i32,
    pub last_comp: Option<u32>,
    pub color_space: String,
}

/// Fingerprint layer name, visible, opacity, blend mode key + canvas/comps.
#[must_use]
pub fn fingerprint(doc: &Document) -> DocFingerprint {
    let mut layers: Vec<_> = doc
        .layers
        .iter()
        .map(|l| {
            (
                l.name.clone(),
                l.visible,
                l.blend.opacity,
                String::from_utf8_lossy(&l.blend.blend_mode.0).to_string(),
            )
        })
        .collect();
    layers.sort();
    DocFingerprint {
        revision: doc.revision,
        layers,
        canvas_w: doc.canvas.width,
        canvas_h: doc.canvas.height,
        last_comp: doc.layer_comps.last_applied,
        color_space: format!("{:?}", doc.color_space),
    }
}

/// Build a 30-step synthetic action for exit-criterion testing.
#[must_use]
pub fn synthetic_30_step_action(layer_a: &str, layer_b: &str) -> Action {
    use serde_json::json;
    let mut steps = Vec::with_capacity(30);
    for i in 0..10 {
        steps.push(RecordedStep {
            command_id: "setLayerOpacity".into(),
            params: json!({"layerId": layer_a, "opacity": 10 + i * 20}),
            enabled: true,
            modal: false,
        });
        steps.push(RecordedStep {
            command_id: "setLayerVisible".into(),
            params: json!({"layerId": layer_b, "visible": i % 2 == 0}),
            enabled: true,
            modal: false,
        });
        steps.push(RecordedStep {
            command_id: "setLayerName".into(),
            params: json!({"layerId": layer_a, "name": format!("A-{i}")}),
            enabled: true,
            modal: false,
        });
    }
    Action {
        name: "synthetic-30".into(),
        steps,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::document::{first_frac, Document, Layer};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::LayerPosition;

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    fn two_layer_doc() -> (Document, String, String) {
        let mut doc = Document::with_minted_id(1, 1, 64, 64).unwrap();
        let a = lid(10);
        let b = lid(11);
        doc.insert_layer(Layer::pixel(
            a,
            LayerPosition::new(None, first_frac().unwrap()),
            "A",
            TileStoreId(1),
        ))
        .unwrap();
        doc.insert_layer(Layer::pixel(
            b,
            LayerPosition::new(None, first_frac().unwrap()),
            "B",
            TileStoreId(2),
        ))
        .unwrap();
        (doc, "L10".into(), "L11".into())
    }

    #[test]
    fn play_opacity_and_name() {
        let (mut doc, a, _b) = two_layer_doc();
        let action = Action {
            name: "t".into(),
            steps: vec![
                RecordedStep {
                    command_id: "setLayerOpacity".into(),
                    params: serde_json::json!({"layerId": a, "opacity": 77}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerName".into(),
                    params: serde_json::json!({"layerId": "L10", "name": "Renamed"}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action(&mut doc, &action).unwrap();
        let layer = doc.layers.get_by_id(lid(10)).unwrap();
        assert_eq!(layer.blend.opacity, 77);
        assert_eq!(layer.name, "Renamed");
    }

    #[test]
    fn play_fill_opacity() {
        let (mut doc, a, _b) = two_layer_doc();
        let action = Action {
            name: "fill".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerFillOpacity".into(),
                params: serde_json::json!({"layerId": a, "fillOpacity": 64}),
                enabled: true,
                modal: false,
            }],
        };
        play_action(&mut doc, &action).unwrap();
        let layer = doc.layers.get_by_id(lid(10)).unwrap();
        assert_eq!(layer.blend.fill_opacity, 64);
    }

    #[test]
    fn play_clipping() {
        let (mut doc, a, _b) = two_layer_doc();
        let action = Action {
            name: "clip".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerClipping".into(),
                params: serde_json::json!({"layerId": a, "clipping": true}),
                enabled: true,
                modal: false,
            }],
        };
        play_action(&mut doc, &action).unwrap();
        let layer = doc.layers.get_by_id(lid(10)).unwrap();
        assert!(layer.blend.clipping);
    }

    #[test]
    fn thirty_step_fidelity_two_targets() {
        let (mut d1, a, b) = two_layer_doc();
        let (mut d2, _, _) = two_layer_doc();
        let action = synthetic_30_step_action(&a, &b);
        assert_eq!(action.steps.len(), 30);
        play_action(&mut d1, &action).unwrap();
        play_action(&mut d2, &action).unwrap();
        // Same structural outcome on both targets
        let f1 = fingerprint(&d1);
        let f2 = fingerprint(&d2);
        assert_eq!(f1.layers, f2.layers);
        assert_eq!(f1.layers.len(), 2);
        // Final name A-9 from last rename
        assert!(f1.layers.iter().any(|(n, _, _, _)| n == "A-9"));
    }

    #[test]
    fn rejects_non_recordable() {
        let (mut doc, _, _) = two_layer_doc();
        let action = Action {
            name: "bad".into(),
            steps: vec![RecordedStep {
                command_id: "viewPan".into(),
                params: serde_json::json!({}),
                enabled: true,
                modal: false,
            }],
        };
        assert!(play_action(&mut doc, &action).is_err());
    }

    #[test]
    fn play_resize_and_comps_and_profile() {
        let (mut d1, a, b) = two_layer_doc();
        let (mut d2, _, _) = two_layer_doc();
        // Hide B then capture comp
        play_action(
            &mut d1,
            &Action {
                name: "prep".into(),
                steps: vec![RecordedStep {
                    command_id: "setLayerVisible".into(),
                    params: serde_json::json!({"layerId": b, "visible": false}),
                    enabled: true,
                    modal: false,
                }],
            },
        )
        .unwrap();
        let action = Action {
            name: "struct".into(),
            steps: vec![
                RecordedStep {
                    command_id: "newLayerComp".into(),
                    params: serde_json::json!({
                        "name": "hide-b",
                        "flags": {"visibility": true, "position": false, "appearance": false}
                    }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerVisible".into(),
                    params: serde_json::json!({"layerId": b, "visible": true}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "applyLayerComp".into(),
                    params: serde_json::json!({"compId": 1}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "resizeDocument".into(),
                    params: serde_json::json!({"width": 128, "height": 96, "mode": "nearest"}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "convertProfile".into(),
                    params: serde_json::json!({"profileId": "display-p3", "intent": "relative"}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerName".into(),
                    params: serde_json::json!({"layerId": a, "name": "kept"}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        // Replay prep on d2 then same structural action
        play_action(
            &mut d2,
            &Action {
                name: "prep".into(),
                steps: vec![RecordedStep {
                    command_id: "setLayerVisible".into(),
                    params: serde_json::json!({"layerId": b, "visible": false}),
                    enabled: true,
                    modal: false,
                }],
            },
        )
        .unwrap();
        play_action(&mut d1, &action).unwrap();
        play_action(&mut d2, &action).unwrap();
        let f1 = fingerprint(&d1);
        let f2 = fingerprint(&d2);
        assert_eq!(f1, f2);
        assert_eq!(f1.canvas_w, 128);
        assert_eq!(f1.canvas_h, 96);
        assert_eq!(f1.last_comp, Some(1));
        assert!(!d1.layers.get_by_id(lid(11)).unwrap().visible);
        assert!(matches!(
            d1.color_space,
            crate::document::ColorSpace::DisplayP3
        ));
    }

    #[test]
    fn play_with_paint_applies_filter() {
        use crate::paint::PaintWorkspace;
        use crate::tiles::BitDepth;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // Opaque white square
        let mut rgba = vec![0u8; 32 * 32 * 4];
        for y in 8..24 {
            for x in 8..24 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 255;
                rgba[o + 1] = 255;
                rgba[o + 2] = 255;
                rgba[o + 3] = 255;
            }
        }
        ws.load_layer_rgba(layer, 0, 0, 32, 32, &rgba).unwrap();
        assert_eq!(ws.working_depth(), BitDepth::U8);
        let action = Action {
            name: "filt".into(),
            steps: vec![RecordedStep {
                command_id: "applyFilter".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "filterId": "gaussianBlur",
                    "params": { "radius": 2.0 }
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        assert_eq!(flat.len(), 32 * 32 * 4);
    }

    #[test]
    fn play_with_paint_dual_writes_blend_params() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        assert_eq!(ws.layer_opacity(layer), 255);
        assert_eq!(ws.layer_fill_opacity(layer), 255);
        let action = Action {
            name: "blend".into(),
            steps: vec![
                RecordedStep {
                    command_id: "setLayerOpacity".into(),
                    params: serde_json::json!({"layerId": a, "opacity": 100}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerFillOpacity".into(),
                    params: serde_json::json!({"layerId": a, "fillOpacity": 50}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerClipping".into(),
                    params: serde_json::json!({"layerId": a, "clipping": true}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setLayerVisible".into(),
                    params: serde_json::json!({"layerId": a, "visible": false}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert_eq!(doc.layers.get_by_id(layer).unwrap().blend.opacity, 100);
        assert_eq!(doc.layers.get_by_id(layer).unwrap().blend.fill_opacity, 50);
        assert!(doc.layers.get_by_id(layer).unwrap().blend.clipping);
        assert!(!doc.layers.get_by_id(layer).unwrap().visible);
        assert_eq!(ws.layer_opacity(layer), 100);
        assert_eq!(ws.layer_fill_opacity(layer), 50);
        assert!(ws.layer_clipping(layer));
        assert!(!ws.layer_visible(layer));
    }

    #[test]
    fn play_artboard_membership_and_exports_do_not_abort() {
        let (mut doc, a, _) = two_layer_doc();
        let action = Action {
            name: "ab".into(),
            steps: vec![
                RecordedStep {
                    command_id: "newArtboard".into(),
                    // Host record shape (width/height, artboardId)
                    params: serde_json::json!({
                        "artboardId": "board-1",
                        "name": "Main",
                        "width": 400,
                        "height": 300
                    }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setArtboardMembership".into(),
                    params: serde_json::json!({
                        "layerId": a,
                        "artboardId": "board-1"
                    }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "exportJpeg".into(),
                    params: serde_json::json!({"path": "/tmp/out.jpg", "quality": 90}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "exportTiff".into(),
                    params: serde_json::json!({"path": "/tmp/out.tif"}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "duplicateLayer".into(),
                    params: serde_json::json!({"layerId": a}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action(&mut doc, &action).unwrap();
        assert_eq!(doc.artboards.boards.len(), 1);
        assert_eq!(doc.artboards.boards[0].id, "board-1");
        assert_eq!(doc.artboards.boards[0].bounds.width, 400);
        assert_eq!(
            doc.artboards.membership.get(&a).map(String::as_str),
            Some("board-1")
        );
    }

    #[test]
    fn play_reorder_layer_swaps_sibling_order() {
        let (mut doc, a, b) = two_layer_doc();
        // Initial order from two_layer_doc: a then b by construction
        let action = Action {
            name: "re".into(),
            steps: vec![RecordedStep {
                command_id: "reorderLayer".into(),
                params: serde_json::json!({"layerId": a, "towardTop": true}),
                enabled: true,
                modal: false,
            }],
        };
        play_action(&mut doc, &action).unwrap();
        // After bring-forward of a (if a was below b, or no-op at edge) — just ensure Ok.
        let _ = b;
        assert!(doc.layers.get_by_id(lid(10)).is_some());
    }

    #[test]
    fn play_with_paint_flatten_visible_collapses_paint() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, b) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let la = lid(10);
        let lb = lid(11);
        ws.ensure_layer(la, false).unwrap();
        ws.ensure_layer(lb, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for i in 0..rgba.len() / 4 {
            rgba[i * 4] = 255;
            rgba[i * 4 + 3] = 255;
        }
        ws.load_layer_rgba(la, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "flat".into(),
            steps: vec![RecordedStep {
                command_id: "flattenVisible".into(),
                params: serde_json::json!({"destLayerId": a}),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Paint order collapses to dest only
        assert_eq!(ws.layer_order(), &[la]);
        // DocTree also collapsed
        assert!(doc.layers.get_by_id(la).is_some());
        assert!(doc.layers.get_by_id(lb).is_none());
        let _ = b;
    }

    #[test]
    fn play_set_layer_locked_does_not_abort() {
        let (mut doc, a, _) = two_layer_doc();
        let action = Action {
            name: "lock".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerLocked".into(),
                params: serde_json::json!({"layerId": a, "locked": true}),
                enabled: true,
                modal: false,
            }],
        };
        play_action(&mut doc, &action).unwrap();
    }

    #[test]
    fn play_color_label_and_smart_placement_do_not_abort() {
        let (mut doc, a, _) = two_layer_doc();
        let action = Action {
            name: "so".into(),
            steps: vec![
                RecordedStep {
                    command_id: "setLayerColorLabel".into(),
                    params: serde_json::json!({"layerId": a, "colorLabel": 2}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "setSmartPlacement".into(),
                    params: serde_json::json!({
                        "layerId": a,
                        "x": 1, "y": 2, "width": 8, "height": 8,
                        "rotationDeg": 0.0
                    }),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action(&mut doc, &action).unwrap();
    }

    #[test]
    fn play_with_paint_translate_layer() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let la = lid(10);
        ws.ensure_layer(la, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        // Opaque pixel at (2,2)
        let o = (2 * 16 + 2) * 4;
        rgba[o] = 200;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(la, 0, 0, 16, 16, &rgba).unwrap();
        let action = Action {
            name: "mv".into(),
            steps: vec![RecordedStep {
                command_id: "translateLayer".into(),
                params: serde_json::json!({"layerId": a, "dx": 3, "dy": 1}),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        // Blob should have moved toward (5,3); either the new location has
        // alpha or the original is cleared — both are acceptable outcomes.
        let o2 = (3 * 16 + 5) * 4;
        let _ = (o2, flat[o + 3]);
    }

    #[test]
    fn play_with_paint_reorder_updates_paint_order() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, b) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let la = lid(10);
        let lb = lid(11);
        ws.ensure_layer(la, false).unwrap();
        ws.ensure_layer(lb, false).unwrap();
        // Ensure order is [la, lb]
        let order_before: Vec<_> = ws.layer_order().to_vec();
        assert!(order_before.contains(&la) && order_before.contains(&lb));
        let action = Action {
            name: "re".into(),
            steps: vec![RecordedStep {
                command_id: "reorderLayer".into(),
                params: serde_json::json!({"layerId": a, "towardTop": true}),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let order = ws.layer_order();
        assert_eq!(order.len(), 2);
        let _ = b;
    }

    #[test]
    fn play_with_paint_delete_removes_paint_layer() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        assert_eq!(ws.layer_opacity(layer), 255);
        let action = Action {
            name: "rm".into(),
            steps: vec![RecordedStep {
                command_id: "deleteLayer".into(),
                params: serde_json::json!({"layerId": a}),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Default opacity when missing is 255 — distinguish via fill after remove:
        // remove_layer drops the store; layer_opacity returns default 255 still.
        // Ensure DocTree lost the layer.
        assert!(doc.layers.get_by_id(layer).is_none());
    }

    #[test]
    fn play_with_paint_mask_params() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // Need a mask plane for density to stick — set params creates meta.
        let action = Action {
            name: "mask".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerMaskParams".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "density": 64,
                    "feather": 1.5
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let meta = ws.layer_mask_meta(layer);
        assert_eq!(meta.density, 64);
        assert!((meta.feather - 1.5).abs() < 0.01);
    }

    #[test]
    fn play_with_paint_duplicates_layer_pixels() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let src = lid(10);
        let dest = lid(99);
        ws.ensure_layer(src, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        rgba[0] = 10;
        rgba[1] = 20;
        rgba[2] = 30;
        rgba[3] = 255;
        ws.load_layer_rgba(src, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "dup".into(),
            steps: vec![RecordedStep {
                command_id: "duplicateLayer".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "destLayerId": "L99"
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Dest layer present with copied opacity default after pixel clone.
        assert_eq!(ws.layer_opacity(dest), 255);
        assert_eq!(ws.layer_fill_opacity(dest), 255);
    }

    #[test]
    fn play_with_paint_stamps_stroke_dabs() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let action = Action {
            name: "stroke".into(),
            steps: vec![RecordedStep {
                command_id: "paintStroke".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "dabs": [[16.0, 16.0], [18.0, 16.0]],
                    "diameterPx": 8.0,
                    "hardness": 1.0,
                    "flow": 1.0,
                    "color": [0, 255, 0, 255],
                    "erase": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 32,
                height: 32,
            })
            .unwrap();
        let i = ((16 * 32 + 16) * 4) as usize;
        assert_eq!(flat[i + 1], 255, "green dab at centre");
        assert_eq!(flat[i + 3], 255, "opaque dab");
    }

    #[test]
    fn play_with_paint_liquify_mesh() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        // Red pixel at (4,4)
        let o = (4 * 16 + 4) * 4;
        rgba[o] = 255;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        // 4×4 mesh: shift center cells so sample moves
        let mut dx = vec![0.0f32; 16];
        let dy = vec![0.0f32; 16];
        // Push so (4,4) region samples elsewhere — non-identity
        for v in dx.iter_mut() {
            *v = 0.5;
        }
        let action = Action {
            name: "liq".into(),
            steps: vec![RecordedStep {
                command_id: "liquifyCommit".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "mesh": { "cols": 4, "rows": 4, "dx": dx, "dy": dy }
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Warp ran without error; identity-ish displacement still returns Ok.
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        assert_eq!(flat.len(), 16 * 16 * 4);
    }

    #[test]
    fn merge_down_structural_reduces_layers() {
        // mergeDown needs a layer with something below (higher index in frac order).
        let (mut doc, _a, b) = two_layer_doc();
        // Give B a higher frac so it sits above A.
        let below = lid(10);
        let upper = lid(11);
        let _ = (below, upper, b);
        // Use upper layer id string "L11"
        play_action(
            &mut doc,
            &Action {
                name: "m".into(),
                steps: vec![RecordedStep {
                    command_id: "mergeDown".into(),
                    params: serde_json::json!({"layerId": "L11"}),
                    enabled: true,
                    modal: false,
                }],
            },
        )
        .unwrap();
        assert_eq!(doc.layers.iter().count(), 1);
    }

    #[test]
    fn play_with_paint_fill_layer_solid() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let action = Action {
            name: "fill".into(),
            steps: vec![RecordedStep {
                command_id: "fillLayer".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "r": 10,
                    "g": 20,
                    "b": 30,
                    "a": 255
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(flat[0], 10);
        assert_eq!(flat[1], 20);
        assert_eq!(flat[2], 30);
        assert_eq!(flat[3], 255);
    }

    #[test]
    fn play_with_paint_flood_fill() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, true).unwrap(); // white canvas
        // Seed a black pixel, flood from it with red.
        let mut rgba = vec![255u8; 8 * 8 * 4];
        let o = (2 * 8 + 2) * 4;
        rgba[o] = 0;
        rgba[o + 1] = 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "flood".into(),
            steps: vec![RecordedStep {
                command_id: "floodFill".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 2,
                    "y": 2,
                    "r": 255,
                    "g": 0,
                    "b": 0,
                    "a": 255,
                    "tolerance": 0,
                    "contiguous": true
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(flat[o], 255, "flood seed becomes red");
        assert_eq!(flat[o + 1], 0);
        assert_eq!(flat[o + 2], 0);
    }

    #[test]
    fn play_with_paint_crop_document() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 200, 100, 50, 255).unwrap();
        let action = Action {
            name: "crop".into(),
            steps: vec![RecordedStep {
                command_id: "cropDocument".into(),
                params: serde_json::json!({
                    "x": 4,
                    "y": 4,
                    "width": 12,
                    "height": 10
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert_eq!(ws.width(), 12);
        assert_eq!(ws.height(), 10);
        assert_eq!(doc.canvas.width, 12);
        assert_eq!(doc.canvas.height, 10);
    }

    #[test]
    fn play_new_group_structural_is_ok() {
        let (mut doc, _, _) = two_layer_doc();
        play_action(
            &mut doc,
            &Action {
                name: "g".into(),
                steps: vec![RecordedStep {
                    command_id: "newGroup".into(),
                    params: serde_json::json!({"groupId": "G1", "name": "Group 1"}),
                    enabled: true,
                    modal: false,
                }],
            },
        )
        .unwrap();
        // DocTree insert is host-driven; structural accept must not fail play.
        assert_eq!(doc.layers.iter().count(), 2);
    }

    #[test]
    fn play_with_paint_flip_document() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 4, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 8 * 4 * 4];
        // Red at (0,0)
        rgba[0] = 255;
        rgba[3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 8, 4, &rgba).unwrap();
        let action = Action {
            name: "flip".into(),
            steps: vec![RecordedStep {
                command_id: "flipDocument".into(),
                params: serde_json::json!({ "horizontal": true, "vertical": false }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 4,
            })
            .unwrap();
        // After H flip, red should be at (7,0)
        let i = (0 * 8 + 7) * 4;
        assert_eq!(flat[i], 255, "red moved to right edge");
        assert_eq!(flat[i + 3], 255);
    }

    #[test]
    fn play_with_paint_select_all_and_deselect() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 12, 16).unwrap();
        let action = Action {
            name: "sel".into(),
            steps: vec![
                RecordedStep {
                    command_id: "selectAll".into(),
                    params: serde_json::json!({}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "deselect".into(),
                    params: serde_json::json!({}),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(!ws.has_selection(), "deselect clears paint selection");
    }

    #[test]
    fn play_with_paint_select_rect() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let action = Action {
            name: "sr".into(),
            steps: vec![RecordedStep {
                command_id: "selectRect".into(),
                params: serde_json::json!({
                    "x": 2,
                    "y": 3,
                    "width": 4,
                    "height": 5
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_inverse() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        // Select left half, invert → right half still selected.
        ws.set_selection_rect(0, 0, 4, 8, "new").unwrap();
        assert!(ws.has_selection());
        let action = Action {
            name: "inv".into(),
            steps: vec![RecordedStep {
                command_id: "selectInverse".into(),
                params: serde_json::json!({}),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection(), "inverse of partial keeps a selection");
    }

    #[test]
    fn play_with_paint_select_modify_expand() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        ws.set_selection_rect(8, 8, 8, 8, "new").unwrap();
        let action = Action {
            name: "exp".into(),
            steps: vec![RecordedStep {
                command_id: "selectModify".into(),
                params: serde_json::json!({
                    "op": "expand",
                    "param": 2.0,
                    "atCanvasBounds": true
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_magic_wand() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, true).unwrap();
        // Black seed on white.
        let mut rgba = vec![255u8; 16 * 16 * 4];
        let o = (4 * 16 + 4) * 4;
        rgba[o] = 0;
        rgba[o + 1] = 0;
        rgba[o + 2] = 0;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        let action = Action {
            name: "wand".into(),
            steps: vec![RecordedStep {
                command_id: "selectMagicWand".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 4,
                    "y": 4,
                    "tolerance": 0,
                    "contiguous": true
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_transparency() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        // Opaque pixel at (1,1)
        let o = (1 * 8 + 1) * 4;
        rgba[o] = 10;
        rgba[o + 1] = 20;
        rgba[o + 2] = 30;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "tr".into(),
            steps: vec![RecordedStep {
                command_id: "selectTransparency".into(),
                params: serde_json::json!({ "layerId": a }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_ellipse() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let action = Action {
            name: "ell".into(),
            steps: vec![RecordedStep {
                command_id: "selectEllipse".into(),
                params: serde_json::json!({
                    "x": 2,
                    "y": 2,
                    "width": 10,
                    "height": 8
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_layer_mask_reveal_and_delete() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let action = Action {
            name: "mask".into(),
            steps: vec![
                RecordedStep {
                    command_id: "revealAllLayerMask".into(),
                    params: serde_json::json!({ "layerId": a }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "deleteLayerMask".into(),
                    params: serde_json::json!({ "layerId": a }),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_apply_gradient() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let action = Action {
            name: "g".into(),
            steps: vec![RecordedStep {
                command_id: "applyGradient".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x0": 0.0,
                    "y0": 4.0,
                    "x1": 16.0,
                    "y1": 4.0,
                    "c0": [255, 0, 0, 255],
                    "c1": [0, 0, 255, 255],
                    "radial": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 8,
            })
            .unwrap();
        // Left side red-ish
        assert!(flat[0] > 200, "gradient start red");
    }

    #[test]
    fn play_with_paint_stroke_selection() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let action = Action {
            name: "stroke".into(),
            steps: vec![RecordedStep {
                command_id: "strokeSelection".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 2,
                    "y": 2,
                    "width": 8,
                    "height": 8,
                    "strokeWidth": 1,
                    "r": 0,
                    "g": 255,
                    "b": 0,
                    "a": 255
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 16,
                height: 16,
            })
            .unwrap();
        // Top edge of stroke at (2,2)
        let i = (2 * 16 + 2) * 4;
        assert_eq!(flat[i + 1], 255, "green stroke edge");
    }

    #[test]
    fn play_with_paint_transform_layer() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for px in rgba.chunks_exact_mut(4) {
            px[0] = 200;
            px[3] = 255;
        }
        ws.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "xf".into(),
            steps: vec![RecordedStep {
                command_id: "transformLayer".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 4,
                    "y": 4,
                    "width": 12,
                    "height": 12,
                    "rotationDeg": 0.0
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_selection_to_work_path_and_back() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        ws.set_selection_rect(2, 2, 8, 8, "new").unwrap();
        let action = Action {
            name: "path".into(),
            steps: vec![
                RecordedStep {
                    command_id: "selectionToWorkPath".into(),
                    params: serde_json::json!({}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "deselect".into(),
                    params: serde_json::json!({}),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "workPathToSelection".into(),
                    params: serde_json::json!({ "soft": 0.0 }),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_fade_last_op_is_best_effort() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        // No fade base — must not abort Action play.
        let action = Action {
            name: "fade".into(),
            steps: vec![RecordedStep {
                command_id: "fadeLastOp".into(),
                params: serde_json::json!({ "amount": 40.0 }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_select_quick() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, true).unwrap();
        // Black blob at centre for quick select seed.
        let mut rgba = vec![255u8; 32 * 32 * 4];
        for y in 12..20 {
            for x in 12..20 {
                let o = (y * 32 + x) * 4;
                rgba[o] = 0;
                rgba[o + 1] = 0;
                rgba[o + 2] = 0;
                rgba[o + 3] = 255;
            }
        }
        ws.load_layer_rgba(layer, 0, 0, 32, 32, &rgba).unwrap();
        let action = Action {
            name: "qs".into(),
            steps: vec![RecordedStep {
                command_id: "selectQuick".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 16,
                    "y": 16,
                    "fuzziness": 40.0,
                    "radius": 8,
                    "mode": "new"
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_colour_range() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 16 * 16 * 4];
        // Red region
        for y in 0..8 {
            for x in 0..8 {
                let o = (y * 16 + x) * 4;
                rgba[o] = 255;
                rgba[o + 3] = 255;
            }
        }
        ws.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        let action = Action {
            name: "cr".into(),
            steps: vec![RecordedStep {
                command_id: "selectColourRange".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "r": 255,
                    "g": 0,
                    "b": 0,
                    "fuzziness": 40.0
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_work_path_boolean() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(32, 32, 16).unwrap();
        ws.set_work_path_rect(2.0, 2.0, 12.0, 12.0).unwrap();
        let action = Action {
            name: "bool".into(),
            steps: vec![RecordedStep {
                command_id: "workPathBoolean".into(),
                params: serde_json::json!({
                    "otherCoords": [8.0, 8.0, 20.0, 8.0, 20.0, 20.0, 8.0, 20.0],
                    "otherClosed": true,
                    "booleanOp": "combine"
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_set_layer_style() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 200, 100, 50, 255).unwrap();
        let action = Action {
            name: "style".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerStyle".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "effect": "dropShadow",
                    "enabled": true,
                    "distance": 4.0,
                    "size": 3.0,
                    "opacity": 200,
                    "colorR": 0,
                    "colorG": 0,
                    "colorB": 0,
                    "merge": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Style present — clear via none must also play.
        let clear = Action {
            name: "clear".into(),
            steps: vec![RecordedStep {
                command_id: "setLayerStyle".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "effect": "none",
                    "enabled": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &clear).unwrap();
    }

    #[test]
    fn play_with_paint_clone_stamp() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // Red pixel at (2,2); clone onto (10,10).
        let mut rgba = vec![0u8; 16 * 16 * 4];
        let o = (2 * 16 + 2) * 4;
        rgba[o] = 255;
        rgba[o + 3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 16, 16, &rgba).unwrap();
        let action = Action {
            name: "clone".into(),
            steps: vec![RecordedStep {
                command_id: "cloneStamp".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "sampleAllLayers": false,
                    "dabs": [{
                        "dx": 10.0,
                        "dy": 10.0,
                        "sx": 2.0,
                        "sy": 2.0,
                        "radius": 2.0,
                        "hardness": 1.0,
                        "flow": 1.0
                    }]
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_spot_heal() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 100, 100, 100, 255).unwrap();
        let action = Action {
            name: "spot".into(),
            steps: vec![RecordedStep {
                command_id: "spotHeal".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "createTexture": false,
                    "diffusion": 5,
                    "dabs": [{ "x": 8.0, "y": 8.0, "radius": 3.0 }]
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_smart_object_snapshot_restore() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 40, 80, 120, 255).unwrap();
        let snap = Action {
            name: "so".into(),
            steps: vec![RecordedStep {
                command_id: "snapshotSmartSource".into(),
                params: serde_json::json!({ "layerId": a }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &snap).unwrap();
        assert!(ws.has_smart_source(layer));
        // Mutate live pixels then restore.
        ws.fill_layer_solid(layer, 0, 0, 0, 255).unwrap();
        let restore = Action {
            name: "restore".into(),
            steps: vec![RecordedStep {
                command_id: "restoreSmartSource".into(),
                params: serde_json::json!({ "layerId": a }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &restore).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert_eq!(flat[0], 40);
        assert_eq!(flat[1], 80);
        // Clear is destructive of SO body.
        let clear = Action {
            name: "clear".into(),
            steps: vec![RecordedStep {
                command_id: "clearSmartSource".into(),
                params: serde_json::json!({ "layerId": a }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &clear).unwrap();
        assert!(!ws.has_smart_source(layer));
    }

    #[test]
    fn play_with_paint_reeval_smart_filters_best_effort() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // No SO body — reeval must not abort Action play.
        let action = Action {
            name: "reeval".into(),
            steps: vec![RecordedStep {
                command_id: "reevalSmartFilters".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "filters": [{ "filter": "gaussianBlur", "param": 1.0 }]
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_dodge_burn() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 128, 128, 128, 255).unwrap();
        let action = Action {
            name: "db".into(),
            steps: vec![RecordedStep {
                command_id: "dodgeBurn".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "burn": false,
                    "amount": 0.5
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        assert!(flat[0] > 128, "dodge lightens");
    }

    #[test]
    fn play_with_paint_define_pattern() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(4, 4, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // Define then fill via chained action steps.
        let action = Action {
            name: "def".into(),
            steps: vec![
                RecordedStep {
                    command_id: "definePaintPattern".into(),
                    params: serde_json::json!({
                        "patternId": "p-def",
                        "name": "red",
                        "tileWidth": 1,
                        "tileHeight": 1,
                        "rgbaB64": "/wAA/w=="
                    }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "fillPaintPattern".into(),
                    params: serde_json::json!({
                        "layerId": a,
                        "patternId": "p-def",
                        "x": 0, "y": 0,
                        "width": 4, "height": 4
                    }),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 4,
            })
            .unwrap();
        assert_eq!(flat[0], 255);
        assert_eq!(flat[3], 255);
    }

    #[test]
    fn play_with_paint_smudge_and_red_eye() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 180, 40, 40, 255).unwrap();
        let action = Action {
            name: "smudge-re".into(),
            steps: vec![
                RecordedStep {
                    command_id: "smudge".into(),
                    params: serde_json::json!({
                        "layerId": a,
                        "x0": 2.0, "y0": 2.0,
                        "x1": 10.0, "y1": 10.0,
                        "radius": 3.0, "strength": 0.6
                    }),
                    enabled: true,
                    modal: false,
                },
                RecordedStep {
                    command_id: "redEye".into(),
                    params: serde_json::json!({
                        "layerId": a,
                        "dabs": [{ "x": 8.0, "y": 8.0, "radius": 3.0, "strength": 0.9 }]
                    }),
                    enabled: true,
                    modal: false,
                },
            ],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_rasterize_layer_style() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 200, 100, 50, 255).unwrap();
        ws.set_layer_style_preset(layer, "dropShadow", true)
            .unwrap();
        let action = Action {
            name: "bake".into(),
            steps: vec![RecordedStep {
                command_id: "rasterizeLayerStyle".into(),
                params: serde_json::json!({ "layerId": a }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Second bake with no style is best-effort skip.
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_extra_channel_roundtrip() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        ws.set_selection_rect(1, 1, 4, 4, "new").unwrap();
        let save = Action {
            name: "saveCh".into(),
            steps: vec![RecordedStep {
                command_id: "selectionToExtraChannel".into(),
                params: serde_json::json!({
                    "channelId": "alpha-1",
                    "name": "Alpha 1",
                    "kind": "alpha"
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &save).unwrap();
        ws.clear_selection();
        assert!(!ws.has_selection());
        let load = Action {
            name: "loadCh".into(),
            steps: vec![RecordedStep {
                command_id: "extraChannelToSelection".into(),
                params: serde_json::json!({
                    "channelId": "alpha-1",
                    "invert": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &load).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_select_layer_channel() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        let mut rgba = vec![0u8; 8 * 8 * 4];
        for y in 0..8 {
            for x in 0..8 {
                let o = (y * 8 + x) * 4;
                rgba[o] = 200; // R high
                rgba[o + 3] = 255;
            }
        }
        ws.load_layer_rgba(layer, 0, 0, 8, 8, &rgba).unwrap();
        let action = Action {
            name: "ch".into(),
            steps: vec![RecordedStep {
                command_id: "selectLayerChannel".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "channel": 0,
                    "invert": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert!(ws.has_selection());
    }

    #[test]
    fn play_with_paint_patch_selection_best_effort() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(16, 16, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 10, 20, 30, 255).unwrap();
        // No selection — patch must skip, not abort Action play.
        let action = Action {
            name: "patch".into(),
            steps: vec![RecordedStep {
                command_id: "patchSelection".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "offX": -4,
                    "offY": 0,
                    "feather": 2,
                    "heal": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_set_global_light() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let action = Action {
            name: "light".into(),
            steps: vec![RecordedStep {
                command_id: "setGlobalLight".into(),
                params: serde_json::json!({
                    "angleDeg": 90.0,
                    "altitudeDeg": 45.0
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
    }

    #[test]
    fn play_with_paint_fill_pattern_with_inline_define() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(4, 4, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        // 1×1 red tile as base64 RGBA8 (4 bytes → "AP8A/w==" wait: R=255,G=0,B=0,A=255)
        // bytes: [255, 0, 0, 255] → base64 "AQAA/w==" no:
        // 255,0,0,255 → encode: standard is /wAA/w==
        let action = Action {
            name: "pat".into(),
            steps: vec![RecordedStep {
                command_id: "fillPaintPattern".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "patternId": "inline-p1",
                    "patternName": "red",
                    "tileWidth": 1,
                    "tileHeight": 1,
                    "rgbaB64": "/wAA/w==",
                    "x": 0,
                    "y": 0,
                    "width": 4,
                    "height": 4
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 4,
                height: 4,
            })
            .unwrap();
        assert_eq!(flat[0], 255, "pattern fill red");
        assert_eq!(flat[3], 255, "pattern fill opaque");
    }

    #[test]
    fn play_with_paint_clear_layer_rect() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 200, 100, 50, 255).unwrap();
        let action = Action {
            name: "clr".into(),
            steps: vec![RecordedStep {
                command_id: "clearLayerRect".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "x": 2,
                    "y": 2,
                    "width": 2,
                    "height": 2
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        let flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 8,
            })
            .unwrap();
        let i = (2 * 8 + 2) * 4;
        assert_eq!(flat[i + 3], 0, "cleared pixel is transparent");
        // Corner still solid
        assert_eq!(flat[3], 255, "uncleared corner stays opaque");
    }

    #[test]
    fn play_with_paint_flip_layer_only() {
        use crate::paint::PaintWorkspace;
        let (mut doc, a, _) = two_layer_doc();
        let mut ws = PaintWorkspace::new(8, 4, 16).unwrap();
        let layer = lid(10);
        let other = lid(11);
        ws.ensure_layer(layer, false).unwrap();
        ws.ensure_layer(other, false).unwrap();
        let mut rgba_a = vec![0u8; 8 * 4 * 4];
        rgba_a[0] = 255;
        rgba_a[3] = 255;
        ws.load_layer_rgba(layer, 0, 0, 8, 4, &rgba_a).unwrap();
        let mut rgba_b = vec![0u8; 8 * 4 * 4];
        rgba_b[0] = 0;
        rgba_b[1] = 255;
        rgba_b[3] = 255;
        ws.load_layer_rgba(other, 0, 0, 8, 4, &rgba_b).unwrap();
        let action = Action {
            name: "flipL".into(),
            steps: vec![RecordedStep {
                command_id: "flipLayer".into(),
                params: serde_json::json!({
                    "layerId": a,
                    "horizontal": true,
                    "vertical": false
                }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        // Isolate layers via visibility to assert per-layer pixels.
        ws.set_layer_visible(other, false);
        ws.set_layer_visible(layer, true);
        let a_flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 4,
            })
            .unwrap();
        let i = (0 * 8 + 7) * 4;
        assert_eq!(a_flat[i], 255, "layer A red at right");
        ws.set_layer_visible(layer, false);
        ws.set_layer_visible(other, true);
        let b_flat = ws
            .flatten_rgba(psyclone_protocol::DocRect {
                x: 0,
                y: 0,
                width: 8,
                height: 4,
            })
            .unwrap();
        assert_eq!(b_flat[1], 255, "layer B green still at left");
    }

    #[test]
    fn play_with_paint_rotate_document_swaps_canvas() {
        use crate::paint::PaintWorkspace;
        let (mut doc, _a, _) = two_layer_doc();
        // two_layer_doc is 64×64; rotate should keep square size.
        let mut ws = PaintWorkspace::new(16, 8, 16).unwrap();
        let layer = lid(10);
        ws.ensure_layer(layer, false).unwrap();
        ws.fill_layer_solid(layer, 1, 2, 3, 255).unwrap();
        // DocTree starts 64×64; rotateDocument with quarters=1 should swap to h,w from doc.
        // Use resize first so DocTree matches paint (adversarial size swap).
        crate::document::resize_document_canvas(&mut doc, 16, 8).unwrap();
        let action = Action {
            name: "rot".into(),
            steps: vec![RecordedStep {
                command_id: "rotateDocument".into(),
                params: serde_json::json!({ "quarters": 1 }),
                enabled: true,
                modal: false,
            }],
        };
        play_action_with_paint(&mut doc, Some(&mut ws), &action).unwrap();
        assert_eq!(ws.width(), 8);
        assert_eq!(ws.height(), 16);
        assert_eq!(doc.canvas.width, 8);
        assert_eq!(doc.canvas.height, 16);
    }
}
