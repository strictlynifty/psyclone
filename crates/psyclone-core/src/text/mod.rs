//! Type engine — **P3-15**. Shaping via **rustybuzz** (ADR-025 Tier 1 HarfBuzz class;
//! operator admission 2026-08-07). Font face loading / fallback is P3-16.

#![allow(missing_docs)]

pub mod fallback;
pub mod shape;

pub use fallback::{default_policy_faces, FallbackChain, FontFaceInfo};
pub use shape::{shape_frame, shape_stub, shape_text};

use serde::{Deserialize, Serialize};

/// One shaped glyph run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GlyphRun {
    pub glyph_ids: Vec<u16>,
    pub advances: Vec<f32>,
    pub font_size: f32,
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
#[must_use]
pub fn layout_lines(runs: &[GlyphRun], origin: [f32; 2], max_width: Option<f32>) -> Vec<[f32; 2]> {
    let mut positions = Vec::new();
    let mut x = origin[0];
    let y = origin[1];
    let max_w = max_width.unwrap_or(f32::INFINITY);
    for run in runs {
        for adv in &run.advances {
            if x - origin[0] + adv > max_w {
                x = origin[0];
            }
            positions.push([x, y]);
            x += adv;
        }
    }
    positions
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
}