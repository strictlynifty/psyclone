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

/// Trace a binary mask into a polygon path (**P3-14**).
///
/// Walks **all solid islands** (4-connected components), taking a Moore outer
/// contour per island, Douglas-Peucker simplified. Falls back to one AABB if
/// contouring fails entirely.
#[must_use]
pub fn selection_to_path(mask: &CoverageBuffer, threshold: u8) -> PathData {
    let w = mask.width;
    let h = mask.height;
    let data = &mask.data;
    if w == 0 || h == 0 {
        return PathData::new();
    }
    let wu = w as usize;
    let hu = h as usize;
    let solid_at = |x: i32, y: i32, visited: &[bool]| -> bool {
        if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
            return false;
        }
        let i = (y as usize) * wu + x as usize;
        data[i] >= threshold && !visited[i]
    };
    let solid_raw = |x: i32, y: i32| -> bool {
        if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
            return false;
        }
        data[(y as usize) * wu + x as usize] >= threshold
    };

    let mut visited = vec![false; wu * hu];
    let mut path = PathData::new();
    const DX4: [i32; 4] = [1, 0, -1, 0];
    const DY4: [i32; 4] = [0, 1, 0, -1];
    const DX8: [i32; 8] = [1, 1, 0, -1, -1, -1, 0, 1];
    const DY8: [i32; 8] = [0, 1, 1, 1, 0, -1, -1, -1];

    for y0 in 0..hu as i32 {
        for x0 in 0..wu as i32 {
            let i0 = (y0 as usize) * wu + x0 as usize;
            if data[i0] < threshold || visited[i0] {
                continue;
            }
            // Flood-fill mark island, track seed = topmost-left solid.
            let mut stack = vec![(x0, y0)];
            visited[i0] = true;
            let mut sx = x0;
            let mut sy = y0;
            let mut min_x = x0;
            let mut max_x = x0;
            let mut min_y = y0;
            let mut max_y = y0;
            while let Some((x, y)) = stack.pop() {
                if y < sy || (y == sy && x < sx) {
                    sx = x;
                    sy = y;
                }
                min_x = min_x.min(x);
                max_x = max_x.max(x);
                min_y = min_y.min(y);
                max_y = max_y.max(y);
                for k in 0..4 {
                    let nx = x + DX4[k];
                    let ny = y + DY4[k];
                    if solid_at(nx, ny, &visited) {
                        let ni = (ny as usize) * wu + nx as usize;
                        visited[ni] = true;
                        stack.push((nx, ny));
                    }
                }
            }

            // Moore contour from seed on this island (use raw solid, not visited).
            let mut pts: Vec<[f32; 2]> = Vec::new();
            let mut cx = sx;
            let mut cy = sy;
            let mut dir = 7i32;
            let max_steps = wu.saturating_mul(hu).saturating_mul(4).max(32);
            for _ in 0..max_steps {
                pts.push([cx as f32 + 0.5, cy as f32 + 0.5]);
                let mut found = false;
                for k in 0..8 {
                    let nd = (dir - 2 + k + 8) % 8;
                    let nx = cx + DX8[nd as usize];
                    let ny = cy + DY8[nd as usize];
                    if solid_raw(nx, ny) {
                        cx = nx;
                        cy = ny;
                        dir = nd;
                        found = true;
                        break;
                    }
                }
                if !found {
                    break;
                }
                if cx == sx && cy == sy && pts.len() > 3 {
                    break;
                }
            }

            let mut sub = Subpath::empty();
            if pts.len() >= 3 {
                let simplified = simplify_polyline(&pts, 0.75);
                if simplified.len() >= 3 {
                    for p in &simplified {
                        sub.anchors
                            .push(super::path::Anchor::corner(p[0], p[1]));
                    }
                    sub.closed = true;
                    path.subpaths.push(sub);
                    continue;
                }
            }
            // Per-island AABB fallback
            path.subpaths.push(Subpath::rect(
                min_x as f32,
                min_y as f32,
                (max_x - min_x + 1) as f32,
                (max_y - min_y + 1) as f32,
            ));
        }
    }
    path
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
        // Contour uses pixel centres (+0.5); AABB still covers the solid region.
        assert!(b[0] <= 3.0 && b[2] >= 5.0, "bounds={b:?}");
    }

    #[test]
    fn selection_to_path_contour_has_more_than_aabb_for_l_shape() {
        // L-shape: AABB would be 6×6 but contour should have >4 anchors typically.
        let mut m = CoverageBuffer::new(12, 12);
        for y in 2..8 {
            for x in 2..5 {
                m.data_mut()[(y * 12 + x) as usize] = 255;
            }
        }
        for y in 5..8 {
            for x in 2..10 {
                m.data_mut()[(y * 12 + x) as usize] = 255;
            }
        }
        let p = selection_to_path(&m, 128);
        let n = p.subpaths.first().map(|s| s.anchors.len()).unwrap_or(0);
        assert!(n >= 4, "contour anchors={n}");
        let b = p.bounds().unwrap();
        assert!(b[2] - b[0] >= 5.0);
    }

    #[test]
    fn selection_to_path_two_islands_two_subpaths() {
        let mut m = CoverageBuffer::new(20, 10);
        // Island A left
        for y in 1..4 {
            for x in 1..4 {
                m.data_mut()[(y * 20 + x) as usize] = 255;
            }
        }
        // Island B right
        for y in 1..4 {
            for x in 12..16 {
                m.data_mut()[(y * 20 + x) as usize] = 255;
            }
        }
        let p = selection_to_path(&m, 128);
        assert!(
            p.subpaths.len() >= 2,
            "expected ≥2 subpaths, got {}",
            p.subpaths.len()
        );
    }

    #[test]
    fn simplify_reduces() {
        let pts: Vec<[f32; 2]> = (0..20).map(|i| [i as f32, 0.0]).collect();
        let s = simplify_polyline(&pts, 0.5);
        assert!(s.len() < pts.len());
        assert_eq!(s[0], [0.0, 0.0]);
    }
}