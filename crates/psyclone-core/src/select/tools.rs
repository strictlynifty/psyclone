//! Selection tools — **P2-14 / P2-15**, `06` §3.
//!
//! Geometry → coverage ops on the selection mask store. Model-side only.

#![allow(missing_docs, clippy::indexing_slicing)]

use psyclone_protocol::DocRect;

use super::mask::{combine_coverage, CombineMode};

/// Marquee shape.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MarqueeKind {
    Rect,
    Ellipse,
    SingleRow,
    SingleColumn,
}

/// Selection tool intent (from UI machines).
#[derive(Debug, Clone)]
pub enum SelectToolOp {
    Marquee {
        kind: MarqueeKind,
        rect: DocRect,
        feather: f32,
        anti_alias: bool,
        mode: CombineMode,
    },
    Lasso {
        /// Closed polyline in document space.
        points: Vec<(f32, f32)>,
        feather: f32,
        anti_alias: bool,
        mode: CombineMode,
    },
    MagicWand {
        seed_x: i32,
        seed_y: i32,
        tolerance: u8,
        contiguous: bool,
        mode: CombineMode,
    },
}

/// Sample rectangular marquee coverage at pixel centre (x+0.5, y+0.5).
#[must_use]
pub fn marquee_coverage(kind: MarqueeKind, rect: DocRect, x: i32, y: i32) -> f32 {
    if rect.width <= 0 || rect.height <= 0 {
        return 0.0;
    }
    let px = x as f32 + 0.5;
    let py = y as f32 + 0.5;
    match kind {
        MarqueeKind::Rect => {
            if px >= rect.x as f32
                && px < (rect.x + rect.width) as f32
                && py >= rect.y as f32
                && py < (rect.y + rect.height) as f32
            {
                1.0
            } else {
                0.0
            }
        }
        MarqueeKind::Ellipse => {
            let cx = rect.x as f32 + rect.width as f32 * 0.5;
            let cy = rect.y as f32 + rect.height as f32 * 0.5;
            let rx = (rect.width as f32 * 0.5).max(1e-6);
            let ry = (rect.height as f32 * 0.5).max(1e-6);
            let nx = (px - cx) / rx;
            let ny = (py - cy) / ry;
            if nx * nx + ny * ny <= 1.0 {
                1.0
            } else {
                0.0
            }
        }
        MarqueeKind::SingleRow => {
            if y == rect.y && px >= rect.x as f32 && px < (rect.x + rect.width) as f32 {
                1.0
            } else {
                0.0
            }
        }
        MarqueeKind::SingleColumn => {
            if x == rect.x && py >= rect.y as f32 && py < (rect.y + rect.height) as f32 {
                1.0
            } else {
                0.0
            }
        }
    }
}

/// Even-odd point-in-polygon for lasso.
#[must_use]
pub fn point_in_poly(points: &[(f32, f32)], x: f32, y: f32) -> bool {
    if points.len() < 3 {
        return false;
    }
    let mut inside = false;
    let mut j = points.len() - 1;
    for i in 0..points.len() {
        let (xi, yi) = points[i];
        let (xj, yj) = points[j];
        if ((yi > y) != (yj > y))
            && (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)
        {
            inside = !inside;
        }
        j = i;
    }
    inside
}

/// Combine a new coverage sample with existing selection under a mode.
#[must_use]
pub fn apply_combine(mode: CombineMode, existing: f32, incoming: f32) -> f32 {
    combine_coverage(mode, existing, incoming)
}

/// Soft feather weight: distance to edge in px → coverage multiplier.
#[must_use]
pub fn feather_weight(dist_to_edge: f32, feather_px: f32) -> f32 {
    if feather_px <= 0.0 {
        return if dist_to_edge >= 0.0 { 1.0 } else { 0.0 };
    }
    // dist_to_edge > 0 inside
    ((dist_to_edge / feather_px) + 1.0).clamp(0.0, 1.0)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;

    #[test]
    fn rect_marquee_fills_interior() {
        let r = DocRect {
            x: 0,
            y: 0,
            width: 10,
            height: 10,
        };
        assert!((marquee_coverage(MarqueeKind::Rect, r, 5, 5) - 1.0).abs() < 1e-6);
        assert!(marquee_coverage(MarqueeKind::Rect, r, 20, 20) < 1e-6);
    }

    #[test]
    fn ellipse_centre_full() {
        let r = DocRect {
            x: 0,
            y: 0,
            width: 20,
            height: 20,
        };
        assert!((marquee_coverage(MarqueeKind::Ellipse, r, 10, 10) - 1.0).abs() < 1e-6);
    }

    #[test]
    fn poly_square() {
        let pts = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)];
        assert!(point_in_poly(&pts, 5.0, 5.0));
        assert!(!point_in_poly(&pts, 15.0, 5.0));
    }

    #[test]
    fn combine_exclude() {
        assert!((apply_combine(CombineMode::Exclude, 0.7, 0.3) - 0.4).abs() < 1e-6);
    }
}