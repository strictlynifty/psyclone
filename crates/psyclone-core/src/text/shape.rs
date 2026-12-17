//! Text shaping via rustybuzz — **P3-15**, ADR-025 Tier 1 (HarfBuzz class).
//!
//! Without a font face blob, falls back to advance stubs so headless tests pass.
//! Real faces are loaded through platform font enumeration (P3-16).

#![allow(missing_docs)]

use rustybuzz::{Face, UnicodeBuffer, shape as rb_shape};

use super::{GlyphRun, TextFrame};

/// Shape a UTF-8 string with an optional OpenType face blob.
///
/// When `font_data` is `None` or face construction fails, returns proportional
/// stub advances (same contract as the previous `shape_stub`).
#[must_use]
pub fn shape_text(
    text: &str,
    font_size: f32,
    font_data: Option<&[u8]>,
    face_index: u32,
) -> GlyphRun {
    let n = text.chars().count();
    if n == 0 {
        return GlyphRun {
            glyph_ids: Vec::new(),
            advances: Vec::new(),
            font_size,
            x_offsets: Vec::new(),
            y_offsets: Vec::new(),
        };
    }
    if let Some(data) = font_data {
        if let Some(face) = Face::from_slice(data, face_index) {
            let mut buf = UnicodeBuffer::new();
            buf.push_str(text);
            let output = rb_shape(&face, Vec::new().as_slice(), buf);
            let infos = output.glyph_infos();
            let positions = output.glyph_positions();
            let upem = face.units_per_em().max(1) as f32;
            let scale = font_size / upem;
            let mut glyph_ids = Vec::with_capacity(infos.len());
            let mut advances = Vec::with_capacity(positions.len());
            let mut x_offsets = Vec::with_capacity(positions.len());
            let mut y_offsets = Vec::with_capacity(positions.len());
            for (info, pos) in infos.iter().zip(positions.iter()) {
                glyph_ids.push(info.glyph_id as u16);
                advances.push(pos.x_advance as f32 * scale);
                x_offsets.push(pos.x_offset as f32 * scale);
                y_offsets.push(pos.y_offset as f32 * scale);
            }
            return GlyphRun {
                glyph_ids,
                advances,
                font_size,
                x_offsets,
                y_offsets,
            };
        }
    }
    // Stub: half-em advances (no mark offsets).
    GlyphRun {
        glyph_ids: (0..n as u16).collect(),
        advances: vec![font_size * 0.5; n],
        font_size,
        x_offsets: Vec::new(),
        y_offsets: Vec::new(),
    }
}

/// Headless stub raster: paint axis-aligned bars per advance for tests / fallback.
///
/// Real outline raster is FreeType/skia-class and still host-canvas for interactive
/// type (P3-15/17). This keeps core able to produce a pixel buffer from a [`GlyphRun`]
/// without React holding pixels.
#[must_use]
pub fn rasterize_stub_run(run: &GlyphRun, rgba: [u8; 4], pad: u32) -> (u32, u32, Vec<u8>) {
    let total_w: f32 = run.advances.iter().sum();
    let h = run.font_size.max(1.0).ceil() as u32 + pad * 2;
    let w = (total_w.ceil() as u32).max(1) + pad * 2;
    let mut out = vec![0u8; (w * h * 4) as usize];
    let bar_h = (run.font_size * 0.7).max(1.0).ceil() as i32;
    let baseline = (pad as i32) + (run.font_size * 0.85).ceil() as i32;
    let mut x = pad as f32;
    for (i, adv) in run.advances.iter().enumerate() {
        let ox = run.x_offsets.get(i).copied().unwrap_or(0.0);
        let oy = run.y_offsets.get(i).copied().unwrap_or(0.0);
        let bw = (*adv * 0.85).max(1.0).ceil() as i32;
        let gx = (x + ox).round() as i32;
        let gy = baseline + oy.round() as i32 - bar_h;
        for dy in 0..bar_h {
            for dx in 0..bw {
                let px = gx + dx;
                let py = gy + dy;
                if px < 0 || py < 0 || px >= w as i32 || py >= h as i32 {
                    continue;
                }
                let o = ((py as u32 * w + px as u32) * 4) as usize;
                out[o] = rgba[0];
                out[o + 1] = rgba[1];
                out[o + 2] = rgba[2];
                out[o + 3] = rgba[3];
            }
        }
        x += adv;
    }
    (w, h, out)
}

/// Shape a full [`TextFrame`] into runs (one GlyphRun per style run).
#[must_use]
pub fn shape_frame(frame: &TextFrame, font_data: Option<&[u8]>) -> Vec<GlyphRun> {
    if frame.style_runs.is_empty() {
        return vec![shape_text(&frame.text, 12.0, font_data, 0)];
    }
    let mut out = Vec::with_capacity(frame.style_runs.len());
    for sr in &frame.style_runs {
        let slice: String = frame.text.chars().skip(sr.start).take(sr.len).collect();
        out.push(shape_text(&slice, sr.font_size, font_data, 0));
    }
    out
}

/// Back-compat alias used by existing tests / UI scaffolding.
#[must_use]
pub fn shape_stub(frame: &TextFrame) -> Vec<GlyphRun> {
    shape_frame(frame, None)
}

/// One shaped run after fallback itemization (**P3-16** / `06` §4.12).
#[derive(Debug, Clone, PartialEq)]
pub struct ShapedFallbackRun {
    pub run: GlyphRun,
    pub face_id: Option<String>,
    pub family_used: Option<String>,
    pub substituted: bool,
    pub text: String,
    /// True when every glyph was `.notdef` even after chain walk.
    pub tofu: bool,
}

/// Shape `text` with multi-face fallback.
///
/// 1. Itemize by script/face via `chain` (preferring `requested_family` name).
/// 2. Shape each cluster with the first face blob that covers it.
/// 3. If shaping yields all `.notdef`, walk the remaining chain and re-shape.
/// 4. **`requested_family` is never overwritten** — callers keep it for PSD.
///
/// `faces` maps face **id** → OpenType bytes. Missing blobs fall back to stub advances.
#[must_use]
pub fn shape_with_fallback(
    text: &str,
    font_size: f32,
    requested_family: &str,
    chain: &crate::text::FallbackChain,
    faces: &std::collections::BTreeMap<String, Vec<u8>>,
) -> (Vec<ShapedFallbackRun>, String) {
    let itemized = chain.itemize(text, requested_family);
    let mut out = Vec::with_capacity(itemized.len());
    for fr in itemized {
        let (run, face_id, family_used, tofu) = shape_cluster_with_notdef_walk(
            &fr.text,
            font_size,
            chain,
            faces,
            fr.face_id.as_deref(),
        );
        let substituted = match (family_used.as_deref(), requested_family.trim()) {
            (Some(used), req) if !req.is_empty() => !used.eq_ignore_ascii_case(req),
            (None, req) if !req.is_empty() => true,
            _ => fr.substituted,
        };
        out.push(ShapedFallbackRun {
            run,
            face_id,
            family_used,
            substituted,
            text: fr.text,
            tofu,
        });
    }
    (out, requested_family.to_string())
}

fn shape_cluster_with_notdef_walk(
    cluster: &str,
    font_size: f32,
    chain: &crate::text::FallbackChain,
    faces: &std::collections::BTreeMap<String, Vec<u8>>,
    preferred_face_id: Option<&str>,
) -> (GlyphRun, Option<String>, Option<String>, bool) {
    // Build ordered candidate face indices.
    let mut order: Vec<usize> = Vec::new();
    if let Some(pid) = preferred_face_id {
        if let Some(i) = chain.faces.iter().position(|f| f.id == pid) {
            order.push(i);
        }
    }
    for i in 0..chain.faces.len() {
        if !order.contains(&i) {
            order.push(i);
        }
    }
    if order.is_empty() {
        let run = shape_text(cluster, font_size, None, 0);
        return (run, None, None, true);
    }

    let mut start = 0usize;
    while start < order.len() {
        let fi = order[start];
        let face_info = &chain.faces[fi];
        if !cluster.chars().all(|c| face_info.covers(c as u32)) {
            start += 1;
            continue;
        }
        let data = faces.get(&face_info.id);
        let run = shape_text(cluster, font_size, data.map(|v| v.as_slice()), 0);
        // Stub path (no data) uses non-zero synthetic ids — not notdef.
        // Real shape: glyph 0 = .notdef → try next face.
        if data.is_some() && crate::text::fallback::is_all_notdef(&run.glyph_ids) {
            start += 1;
            continue;
        }
        if data.is_some() && crate::text::fallback::has_notdef(&run.glyph_ids) {
            // Partial notdef: still accept if any ink; host may refine later.
            // Prefer walking if *all* remaining would be better — walk when majority notdef.
            let nd = run.glyph_ids.iter().filter(|&&g| g == 0).count();
            if nd * 2 >= run.glyph_ids.len() && start + 1 < order.len() {
                start += 1;
                continue;
            }
        }
        let tofu = data.is_some() && crate::text::fallback::is_all_notdef(&run.glyph_ids);
        return (
            run,
            Some(face_info.id.clone()),
            Some(face_info.family.clone()),
            tofu,
        );
    }
    // Exhausted chain — stub + tofu.
    let run = shape_text(cluster, font_size, None, 0);
    (run, None, None, true)
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::text::{StyleRun, TextFrame};

    #[test]
    fn stub_without_font_shapes_chars() {
        let f = TextFrame {
            text: "Hi".into(),
            style_runs: vec![StyleRun {
                start: 0,
                len: 2,
                font_family: "sans".into(),
                font_size: 12.0,
                bold: false,
                italic: false,
                color: [0, 0, 0, 255],
            }],
            point: [0.0, 0.0],
            box_width: None,
            box_height: None,
        };
        let runs = shape_stub(&f);
        assert_eq!(runs[0].glyph_ids.len(), 2);
        assert_eq!(runs[0].advances.len(), 2);
    }

    #[test]
    fn shape_with_fallback_preserves_original_family() {
        use crate::text::{FallbackChain, default_policy_faces};
        use std::collections::BTreeMap;
        let chain = FallbackChain::new(default_policy_faces());
        let faces = BTreeMap::new();
        let (runs, orig) = shape_with_fallback("Hi中", 14.0, "RequestedFace", &chain, &faces);
        assert_eq!(orig, "RequestedFace");
        assert!(runs.len() >= 2, "itemize latin+cjk");
        assert!(runs.iter().any(|r| r.substituted));
        // Stub advances without face bytes — not tofu (synthetic ids).
        assert!(
            runs.iter()
                .all(|r| !r.run.advances.is_empty() || r.text.is_empty())
        );
    }
}
