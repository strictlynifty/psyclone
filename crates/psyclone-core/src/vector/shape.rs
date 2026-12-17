//! Shape layers + live shape properties + stroke options — **P3-13**, `06` section 4.14.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::path::{PathData, Subpath};
use crate::document::{FillContent, SolidColor};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum FillRule {
    NonZero,
    EvenOdd,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrokeCap {
    Butt,
    Round,
    Square,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrokeJoin {
    Miter,
    Round,
    Bevel,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrokeAlign {
    Center,
    Inside,
    Outside,
}

/// Vector stroke on a shape layer.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShapeStroke {
    pub enabled: bool,
    pub width: f32,
    pub color: SolidColor,
    pub cap: StrokeCap,
    pub join: StrokeJoin,
    pub miter_limit: f32,
    pub align: StrokeAlign,
    /// Dash lengths in document px; empty = solid.
    pub dashes: Vec<f32>,
    pub dash_offset: f32,
}

impl Default for ShapeStroke {
    fn default() -> Self {
        Self {
            enabled: true,
            width: 1.0,
            color: SolidColor {
                r: 0,
                g: 0,
                b: 0,
                a: 255,
            },
            cap: StrokeCap::Butt,
            join: StrokeJoin::Miter,
            miter_limit: 4.0,
            align: StrokeAlign::Center,
            dashes: Vec::new(),
            dash_offset: 0.0,
        }
    }
}

/// Live shape parameters (re-editable primitives).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum LiveShape {
    Rectangle {
        x: f32,
        y: f32,
        width: f32,
        height: f32,
        corner_radius: f32,
    },
    Ellipse {
        cx: f32,
        cy: f32,
        rx: f32,
        ry: f32,
    },
    Polygon {
        cx: f32,
        cy: f32,
        radius: f32,
        sides: u32,
    },
    Line {
        x0: f32,
        y0: f32,
        x1: f32,
        y1: f32,
    },
    Custom,
}

impl LiveShape {
    /// Rebuild path geometry from live params.
    #[must_use]
    pub fn to_path(&self) -> PathData {
        match *self {
            LiveShape::Rectangle {
                x,
                y,
                width,
                height,
                corner_radius,
            } => {
                if corner_radius <= 0.0 {
                    PathData::from_subpath(Subpath::rect(x, y, width, height))
                } else {
                    rounded_rect_path(x, y, width, height, corner_radius)
                }
            }
            LiveShape::Ellipse { cx, cy, rx, ry } => ellipse_path(cx, cy, rx, ry),
            LiveShape::Polygon {
                cx,
                cy,
                radius,
                sides,
            } => polygon_path(cx, cy, radius, sides.max(3)),
            LiveShape::Line { x0, y0, x1, y1 } => PathData::from_subpath(Subpath {
                anchors: vec![
                    super::path::Anchor::corner(x0, y0),
                    super::path::Anchor::corner(x1, y1),
                ],
                closed: false,
            }),
            LiveShape::Custom => PathData::new(),
        }
    }
}

/// Shape layer payload (also usable without full LayerBody wiring).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShapeLayer {
    pub path: PathData,
    pub fill: FillContent,
    pub stroke: Option<ShapeStroke>,
    pub live: Option<LiveShape>,
    pub fill_rule: FillRule,
}

impl ShapeLayer {
    #[must_use]
    pub fn rectangle(x: f32, y: f32, w: f32, h: f32, fill: FillContent) -> Self {
        let live = LiveShape::Rectangle {
            x,
            y,
            width: w,
            height: h,
            corner_radius: 0.0,
        };
        Self {
            path: live.to_path(),
            fill,
            stroke: None,
            live: Some(live),
            fill_rule: FillRule::NonZero,
        }
    }

    #[must_use]
    pub fn ellipse(cx: f32, cy: f32, rx: f32, ry: f32, fill: FillContent) -> Self {
        let live = LiveShape::Ellipse { cx, cy, rx, ry };
        Self {
            path: live.to_path(),
            fill,
            stroke: Some(ShapeStroke::default()),
            live: Some(live),
            fill_rule: FillRule::NonZero,
        }
    }

    #[must_use]
    pub fn line(x0: f32, y0: f32, x1: f32, y1: f32, stroke: ShapeStroke) -> Self {
        let live = LiveShape::Line { x0, y0, x1, y1 };
        Self {
            path: live.to_path(),
            // Transparent fill — stroke carries the line (**P3-13**).
            fill: FillContent::Solid(SolidColor {
                r: 0,
                g: 0,
                b: 0,
                a: 0,
            }),
            stroke: Some(stroke),
            live: Some(live),
            fill_rule: FillRule::NonZero,
        }
    }

    /// Sync path from live shape if present.
    pub fn sync_from_live(&mut self) {
        if let Some(live) = &self.live {
            self.path = live.to_path();
        }
    }
}

fn rounded_rect_path(x: f32, y: f32, w: f32, h: f32, mut r: f32) -> PathData {
    r = r.min(w * 0.5).min(h * 0.5).max(0.0);
    // Approximate corners with smooth anchors (kappa for circle quarter).
    let k = 0.552_284_8 * r;
    use super::path::Anchor;
    let mut sp = Subpath {
        anchors: Vec::new(),
        closed: true,
    };
    // Top edge left → right
    sp.anchors
        .push(Anchor::smooth(x + r, y, [x + r, y], [x + r + k, y]));
    sp.anchors.push(Anchor::smooth(
        x + w - r,
        y,
        [x + w - r - k, y],
        [x + w - r, y],
    ));
    // TR corner to right edge
    sp.anchors.push(Anchor::smooth(
        x + w,
        y + r,
        [x + w, y + r - k],
        [x + w, y + r + k],
    ));
    sp.anchors.push(Anchor::smooth(
        x + w,
        y + h - r,
        [x + w, y + h - r - k],
        [x + w, y + h - r],
    ));
    // BR
    sp.anchors.push(Anchor::smooth(
        x + w - r,
        y + h,
        [x + w - r + k, y + h],
        [x + w - r - k, y + h],
    ));
    sp.anchors.push(Anchor::smooth(
        x + r,
        y + h,
        [x + r + k, y + h],
        [x + r, y + h],
    ));
    // BL
    sp.anchors.push(Anchor::smooth(
        x,
        y + h - r,
        [x, y + h - r + k],
        [x, y + h - r - k],
    ));
    sp.anchors
        .push(Anchor::smooth(x, y + r, [x, y + r + k], [x, y + r]));
    PathData::from_subpath(sp)
}

fn ellipse_path(cx: f32, cy: f32, rx: f32, ry: f32) -> PathData {
    let kx = 0.552_284_8 * rx;
    let ky = 0.552_284_8 * ry;
    use super::path::Anchor;
    let sp = Subpath {
        anchors: vec![
            Anchor::smooth(cx + rx, cy, [cx + rx, cy - ky], [cx + rx, cy + ky]),
            Anchor::smooth(cx, cy + ry, [cx + kx, cy + ry], [cx - kx, cy + ry]),
            Anchor::smooth(cx - rx, cy, [cx - rx, cy + ky], [cx - rx, cy - ky]),
            Anchor::smooth(cx, cy - ry, [cx - kx, cy - ry], [cx + kx, cy - ry]),
        ],
        closed: true,
    };
    PathData::from_subpath(sp)
}

fn polygon_path(cx: f32, cy: f32, radius: f32, sides: u32) -> PathData {
    use super::path::Anchor;
    let n = sides.max(3);
    let mut anchors = Vec::with_capacity(n as usize);
    for i in 0..n {
        let a = (i as f32 / n as f32) * std::f32::consts::TAU - std::f32::consts::FRAC_PI_2;
        anchors.push(Anchor::corner(cx + radius * a.cos(), cy + radius * a.sin()));
    }
    PathData::from_subpath(Subpath {
        anchors,
        closed: true,
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::document::SolidColor;

    #[test]
    fn rect_live_sync() {
        let mut s = ShapeLayer::rectangle(
            0.0,
            0.0,
            10.0,
            20.0,
            FillContent::Solid(SolidColor::default()),
        );
        assert_eq!(s.path.subpaths[0].anchors.len(), 4);
        if let Some(LiveShape::Rectangle { width, .. }) = &mut s.live {
            *width = 30.0;
        }
        s.sync_from_live();
        let b = s.path.bounds().unwrap();
        assert!((b[2] - b[0] - 30.0).abs() < 1e-3);
    }

    #[test]
    fn line_and_ellipse_constructors() {
        let e = ShapeLayer::ellipse(
            5.0,
            5.0,
            3.0,
            2.0,
            FillContent::Solid(SolidColor::default()),
        );
        assert!(e.path.subpaths[0].closed);
        assert!(e.stroke.is_some());
        let ln = ShapeLayer::line(0.0, 0.0, 10.0, 0.0, ShapeStroke::default());
        assert!(!ln.path.subpaths[0].closed);
        assert_eq!(ln.path.subpaths[0].anchors.len(), 2);
    }

    #[test]
    fn ellipse_closed() {
        let p = LiveShape::Ellipse {
            cx: 0.0,
            cy: 0.0,
            rx: 5.0,
            ry: 3.0,
        }
        .to_path();
        assert!(p.subpaths[0].closed);
    }
}
