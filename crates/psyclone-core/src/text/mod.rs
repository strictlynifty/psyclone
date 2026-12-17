//! Type engine — **P3-15**. Shaping via **rustybuzz** (ADR-025 Tier 1 HarfBuzz class;
//! operator admission 2026-08-07). Font face loading / fallback is P3-16.

#![allow(missing_docs)]

pub mod fallback;
pub mod shape;

pub use fallback::{
    FallbackChain, FallbackResolve, FallbackRun, FontFaceInfo, Script, default_policy_faces,
    has_notdef, is_all_notdef, itemize_with_chain, next_covering_face, resolve_fallback, script_of,
};
pub use shape::{
    ShapedFallbackRun, rasterize_stub_run, shape_frame, shape_stub, shape_text, shape_with_fallback,
};

use serde::{Deserialize, Serialize};

/// One shaped glyph run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlyphRun {
    pub glyph_ids: Vec<u16>,
    pub advances: Vec<f32>,
    pub font_size: f32,
    /// Per-glyph x offsets from the shaper (scaled to font size), empty when stub.
    #[serde(default)]
    pub x_offsets: Vec<f32>,
    /// Per-glyph y offsets from the shaper (scaled to font size), empty when stub.
    #[serde(default)]
    pub y_offsets: Vec<f32>,
}

/// A style run over a text range.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StyleRun {
    pub start: usize,
    pub len: usize,
    pub font_family: String,
    pub font_size: f32,
    pub bold: bool,
    pub italic: bool,
    pub color: [u8; 4],
}

/// Point or paragraph type frame.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextFrame {
    pub text: String,
    pub style_runs: Vec<StyleRun>,
    pub point: [f32; 2],
    pub box_width: Option<f32>,
    pub box_height: Option<f32>,
}

/// Simple left-to-right layout of runs into baseline positions.
///
/// When `max_width` is set, wraps to the next line (line height = max font size
/// among runs in the frame, or 12). `leading` extra gap is added between lines.
#[must_use]
pub fn layout_lines(runs: &[GlyphRun], origin: [f32; 2], max_width: Option<f32>) -> Vec<[f32; 2]> {
    layout_lines_ex(runs, origin, max_width, 0.0)
}

/// Horizontal alignment for paragraph layout (**P3-15**).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TextAlign {
    #[default]
    Left,
    Center,
    Right,
}

/// Layout with optional leading (extra px between baselines). Left-aligned.
#[must_use]
pub fn layout_lines_ex(
    runs: &[GlyphRun],
    origin: [f32; 2],
    max_width: Option<f32>,
    leading: f32,
) -> Vec<[f32; 2]> {
    layout_lines_aligned(runs, origin, max_width, leading, TextAlign::Left)
}

/// Layout with horizontal alignment within `max_width` (or content width).
#[must_use]
pub fn layout_lines_aligned(
    runs: &[GlyphRun],
    origin: [f32; 2],
    max_width: Option<f32>,
    leading: f32,
    align: TextAlign,
) -> Vec<[f32; 2]> {
    // First pass: left-aligned positions + track line breaks + advances.
    let mut raw: Vec<[f32; 2]> = Vec::new();
    let mut line_of: Vec<usize> = Vec::new();
    let mut advs: Vec<f32> = Vec::new();
    let mut x = origin[0];
    let mut y = origin[1];
    let mut line = 0usize;
    let max_w = max_width.unwrap_or(f32::INFINITY);
    let line_h = runs.iter().map(|r| r.font_size).fold(12.0_f32, f32::max) + leading.max(0.0);
    for run in runs {
        for (gi, adv) in run.advances.iter().enumerate() {
            if x - origin[0] + adv > max_w && x > origin[0] {
                x = origin[0];
                y += line_h;
                line += 1;
            }
            let ox = run.x_offsets.get(gi).copied().unwrap_or(0.0);
            let oy = run.y_offsets.get(gi).copied().unwrap_or(0.0);
            raw.push([x + ox, y + oy]);
            line_of.push(line);
            advs.push(*adv);
            x += adv;
        }
    }
    if matches!(align, TextAlign::Left) || raw.is_empty() {
        return raw;
    }
    // Per-line content width from advances.
    let mut line_w: Vec<f32> = vec![0.0; line + 1];
    for (i, a) in advs.iter().enumerate() {
        let ln = line_of[i];
        line_w[ln] += a;
    }
    let box_w = max_width.unwrap_or_else(|| line_w.iter().copied().fold(0.0_f32, f32::max));
    let mut out = raw;
    for (i, p) in out.iter_mut().enumerate() {
        let ln = line_of[i];
        let w = line_w.get(ln).copied().unwrap_or(0.0);
        let shift = match align {
            TextAlign::Left => 0.0,
            TextAlign::Center => ((box_w - w) * 0.5).max(0.0),
            TextAlign::Right => (box_w - w).max(0.0),
        };
        p[0] += shift;
    }
    out
}

#[cfg(test)]
#[allow(clippy::indexing_slicing, clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn stub_shapes_chars() {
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
        let pos = layout_lines(&runs, [10.0, 20.0], None);
        assert_eq!(pos.len(), 2);
    }

    #[test]
    fn layout_wraps_with_max_width() {
        let run = GlyphRun {
            glyph_ids: vec![1, 2, 3, 4],
            advances: vec![10.0, 10.0, 10.0, 10.0],
            font_size: 12.0,
            x_offsets: vec![],
            y_offsets: vec![],
        };
        let pos = layout_lines_ex(&[run], [0.0, 0.0], Some(25.0), 2.0);
        assert_eq!(pos.len(), 4);
        // Third glyph should wrap (20 already used by two glyphs at width 25)
        assert!(pos[2][1] > pos[0][1], "expected wrap to next baseline");
    }

    #[test]
    fn layout_center_shifts_x() {
        let run = GlyphRun {
            glyph_ids: vec![1, 2],
            advances: vec![10.0, 10.0],
            font_size: 12.0,
            x_offsets: vec![],
            y_offsets: vec![],
        };
        let left = layout_lines_aligned(
            std::slice::from_ref(&run),
            [0.0, 0.0],
            Some(100.0),
            0.0,
            TextAlign::Left,
        );
        let center = layout_lines_aligned(&[run], [0.0, 0.0], Some(100.0), 0.0, TextAlign::Center);
        assert!(
            center[0][0] > left[0][0],
            "center should shift right of left"
        );
        assert!((center[0][0] - 40.0).abs() < 1.0, " (100-20)/2 = 40");
    }

    #[test]
    fn layout_applies_glyph_offsets() {
        let run = GlyphRun {
            glyph_ids: vec![1],
            advances: vec![10.0],
            font_size: 12.0,
            x_offsets: vec![3.0],
            y_offsets: vec![-2.0],
        };
        let pos = layout_lines(&[run], [0.0, 0.0], None);
        assert_eq!(pos.len(), 1);
        assert!((pos[0][0] - 3.0).abs() < 1e-5);
        assert!((pos[0][1] + 2.0).abs() < 1e-5);
    }

    #[test]
    fn stub_raster_fills_opaque() {
        let run = GlyphRun {
            glyph_ids: vec![1, 2],
            advances: vec![8.0, 8.0],
            font_size: 10.0,
            x_offsets: vec![],
            y_offsets: vec![],
        };
        let (w, h, rgba) = crate::text::shape::rasterize_stub_run(&run, [0, 0, 0, 255], 2);
        assert!(w >= 16);
        assert!(h >= 10);
        assert_eq!(rgba.len(), (w * h * 4) as usize);
        // At least one opaque pixel from the stub bars.
        assert!(rgba.chunks(4).any(|p| p[3] > 0));
    }
}
