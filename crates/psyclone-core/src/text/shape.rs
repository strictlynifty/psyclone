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
            for (info, pos) in infos.iter().zip(positions.iter()) {
                glyph_ids.push(info.glyph_id as u16);
                advances.push(pos.x_advance as f32 * scale);
            }
            return GlyphRun {
                glyph_ids,
                advances,
                font_size,
            };
        }
    }
    // Stub: half-em advances.
    GlyphRun {
        glyph_ids: (0..n as u16).collect(),
        advances: vec![font_size * 0.5; n],
        font_size,
    }
}

/// Shape a full [`TextFrame`] into runs (one GlyphRun per style run).
#[must_use]
pub fn shape_frame(frame: &TextFrame, font_data: Option<&[u8]>) -> Vec<GlyphRun> {
    if frame.style_runs.is_empty() {
        return vec![shape_text(&frame.text, 12.0, font_data, 0)];
    }
    let mut out = Vec::with_capacity(frame.style_runs.len());
    for sr in &frame.style_runs {
        let slice: String = frame
            .text
            .chars()
            .skip(sr.start)
            .take(sr.len)
            .collect();
        out.push(shape_text(&slice, sr.font_size, font_data, 0));
    }
    out
}

/// Back-compat alias used by existing tests / UI scaffolding.
#[must_use]
pub fn shape_stub(frame: &TextFrame) -> Vec<GlyphRun> {
    shape_frame(frame, None)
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
}
