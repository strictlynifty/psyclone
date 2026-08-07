//! Path ↔ selection conversion; vector masks — **P3-14**.
//!
//! Operates on flat a8 coverage buffers for algorithm tests; document
//! [`crate::select::SelectionState`] remains tile-backed (P1-27).

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::needless_range_loop)]

use super::path::{flatten_path, hit_test_path, Anchor, PathData, Subpath};

/// Flat 8-bit coverage used by path↔raster conversion helpers.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CoverageBuffer {
    pub width: u32,
    pub height: u32,
    pub data: Vec<u8>,
}

impl CoverageBuffer {
    #[must_use]
    pub fn new(width: u32, height: u32) -> Self {
        let n = (width as usize).saturating_mul(height as usize);
        Self {
            width,
            height,
            data: vec![0u8; n],
        }
    }

    #[must_use]
    pub fn width(&self) -> u32 {
        self.width
    }

    #[must_use]
    pub fn height(&self) -> u32 {
        self.height
    }

    #[must_use]
    pub fn data(&self) -> &[u8] {
        &self.data
    }

    pub fn data_mut(&mut self) -> &mut [u8] {
        &mut self.data
    }
}

/// Rasterize path fill into coverage (even-odd across subpaths).
#[must_use]
pub fn path_to_selection(path: &PathData, width: u32, height: u32, soft: f32) -> CoverageBuffer {
    let mut mask = CoverageBuffer::new(width, height);
    if width == 0 || height == 0 {
        return mask;
    }
    let polys = flatten_path(path, 0.5);
    for y in 0..height {
        for x in 0..width {
            let fx = x as f32 + 0.5;
            let fy = y as f32 + 0.5;
            let mut inside = false;
            for poly in &polys {
                if point_in_poly(poly, fx, fy) {
                    inside = !inside;
                }
            }
            let i = (y * width + x) as usize;
            if inside {
                mask.data[i] = 255;
            } else if soft > 0.0 && hit_test_path(path, fx, fy, soft, false) {
                mask.data[i] = 128;
            }
        }
    }
    mask
}

fn point_in_poly(poly: &[[f32; 2]], x: f32, y: f32) -> bool {
    let mut inside = false;
    let n = poly.len();
    if n < 3 {
        return false;
    }
    let mut j = n - 1;
    for i in 0..n {
        let pi = poly[i];
        let pj = poly[j];
        if ((pi[1] > y) != (pj[1] > y))
            && (x < (pj[0] - pi[0]) * (y - pi[1]) / (pj[1] - pi[1] + 1e-12) + pi[0])
        {
            inside = !inside;
        }
        j = i;
    }
    inside
}

/// Trace a binary mask into a coarse polygon path (AABB of solid region).
#[must_use]
pub fn selection_to_path(mask: &CoverageBuffer, threshold: u8) -> PathData {
    let w = mask.width;
    let h = mask.height;
    let data = &mask.data;
    let mut start = None;
    'outer: for y in 0..h {
        for x in 0..w {
            if data[(y * w + x) as usize] >= threshold {
                start = Some((x as i32, y as i32));
                break 'outer;
            }
        }
    }
    let Some((sx, sy)) = start else {
        return PathData::new();
    };
    let mut min_x = sx;
    let mut max_x = sx;
    let mut min_y = sy;
    let mut max_y = sy;
    for y in 0..h as i32 {
        for x in 0..w as i32 {
            if data[(y * w as i32 + x) as usize] >= threshold {
                min_x = min_x.min(x);
                max_x = max_x.max(x);
                min_y = min_y.min(y);
                max_y = max_y.max(y);
            }
        }
    }
    PathData::from_subpath(Subpath::rect(
        min_x as f32,
        min_y as f32,
        (max_x - min_x + 1) as f32,
        (max_y - min_y + 1) as f32,
    ))
}

/// Douglas-Peucker-lite polyline simplify.
#[must_use]
pub fn simplify_polyline(points: &[[f32; 2]], tol: f32) -> Vec<[f32; 2]> {
    if points.len() < 3 {
        return points.to_vec();
    }
    let mut keep = vec![false; points.len()];
    keep[0] = true;
    keep[points.len() - 1] = true;
    simplify_rec(points, 0, points.len() - 1, tol, &mut keep);
    points
        .iter()
        .enumerate()
        .filter(|(i, _)| keep[*i])
        .map(|(_, p)| *p)
        .collect()
}

fn simplify_rec(points: &[[f32; 2]], i0: usize, i1: usize, tol: f32, keep: &mut [bool]) {
    if i1 <= i0 + 1 {
        return;
    }
    let a = points[i0];
    let b = points[i1];
    let mut max_d = 0.0f32;
    let mut max_i = i0;
    for i in (i0 + 1)..i1 {
        let d = dist_point_seg(points[i], a, b);
        if d > max_d {
            max_d = d;
            max_i = i;
        }
    }
    if max_d > tol {
        keep[max_i] = true;
        simplify_rec(points, i0, max_i, tol, keep);
        simplify_rec(points, max_i, i1, tol, keep);
    }
}

fn dist_point_seg(p: [f32; 2], a: [f32; 2], b: [f32; 2]) -> f32 {
    let vx = b[0] - a[0];
    let vy = b[1] - a[1];
    let len2 = vx * vx + vy * vy;
    if len2 < 1e-12 {
        let dx = p[0] - a[0];
        let dy = p[1] - a[1];
        return (dx * dx + dy * dy).sqrt();
    }
    let t = ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len2;
    let t = t.clamp(0.0, 1.0);
    let qx = a[0] + t * vx;
    let qy = a[1] + t * vy;
    ((p[0] - qx).powi(2) + (p[1] - qy).powi(2)).sqrt()
}

/// Convert simplified polyline to corner-anchor path.
#[must_use]
pub fn polyline_to_path(points: &[[f32; 2]], closed: bool) -> PathData {
    if points.is_empty() {
        return PathData::new();
    }
    PathData::from_subpath(Subpath {
        anchors: points.iter().map(|p| Anchor::corner(p[0], p[1])).collect(),
        closed,
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use super::super::path::Subpath;

    #[test]
    fn path_fills_selection() {
        let path = PathData::from_subpath(Subpath::rect(2.0, 2.0, 4.0, 4.0));
        let m = path_to_selection(&path, 8, 8, 0.0);
        assert_eq!(m.data()[(4 * 8 + 4) as usize], 255);
        assert_eq!(m.data()[0], 0);
    }

    #[test]
    fn selection_to_path_bounds() {
        let mut m = CoverageBuffer::new(10, 10);
        for y in 2..6 {
            for x in 2..6 {
                m.data_mut()[(y * 10 + x) as usize] = 255;
            }
        }
        let p = selection_to_path(&m, 128);
        let b = p.bounds().unwrap();
        assert!(b[0] <= 2.0 && b[2] >= 5.0);
    }

    #[test]
    fn simplify_reduces() {
        let pts: Vec<[f32; 2]> = (0..20).map(|i| [i as f32, 0.0]).collect();
        let s = simplify_polyline(&pts, 0.5);
        assert!(s.len() < pts.len());
        assert_eq!(s[0], [0.0, 0.0]);
    }
}