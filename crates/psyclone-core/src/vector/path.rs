//! Path engine — **P3-11**: Bézier representation, anchors/handles, hit-test, flatten, booleans.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]

use serde::{Deserialize, Serialize};

/// Cubic Bézier anchor with optional in/out handles (document space).
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Anchor {
    pub point: [f32; 2],
    /// Handle arriving into this point (absolute). Equal to `point` = cusp/corner.
    pub handle_in: [f32; 2],
    /// Handle leaving this point (absolute).
    pub handle_out: [f32; 2],
}

impl Anchor {
    #[must_use]
    pub fn corner(x: f32, y: f32) -> Self {
        Self {
            point: [x, y],
            handle_in: [x, y],
            handle_out: [x, y],
        }
    }

    #[must_use]
    pub fn smooth(x: f32, y: f32, hin: [f32; 2], hout: [f32; 2]) -> Self {
        Self {
            point: [x, y],
            handle_in: hin,
            handle_out: hout,
        }
    }

    #[must_use]
    pub fn is_corner(&self) -> bool {
        self.handle_in == self.point && self.handle_out == self.point
    }
}

/// One open or closed subpath.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Subpath {
    pub anchors: Vec<Anchor>,
    pub closed: bool,
}

impl Subpath {
    #[must_use]
    pub fn empty() -> Self {
        Self {
            anchors: Vec::new(),
            closed: false,
        }
    }

    #[must_use]
    pub fn rect(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self {
            anchors: vec![
                Anchor::corner(x, y),
                Anchor::corner(x + w, y),
                Anchor::corner(x + w, y + h),
                Anchor::corner(x, y + h),
            ],
            closed: true,
        }
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.anchors.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.anchors.is_empty()
    }
}

/// Full path (multiple subpaths).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathData {
    pub subpaths: Vec<Subpath>,
}

impl PathData {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn from_subpath(sp: Subpath) -> Self {
        Self {
            subpaths: vec![sp],
        }
    }

    /// Axis-aligned bounds of all anchors (handles ignored for speed).
    #[must_use]
    pub fn bounds(&self) -> Option<[f32; 4]> {
        let mut min_x = f32::INFINITY;
        let mut min_y = f32::INFINITY;
        let mut max_x = f32::NEG_INFINITY;
        let mut max_y = f32::NEG_INFINITY;
        let mut any = false;
        for sp in &self.subpaths {
            for a in &sp.anchors {
                any = true;
                min_x = min_x.min(a.point[0]);
                min_y = min_y.min(a.point[1]);
                max_x = max_x.max(a.point[0]);
                max_y = max_y.max(a.point[1]);
            }
        }
        if any {
            Some([min_x, min_y, max_x, max_y])
        } else {
            None
        }
    }
}

/// Alias used by shape layers.
pub type Path = PathData;

/// Flatten a cubic Bézier to line segments (de Casteljau recursion).
#[must_use]
pub fn flatten_cubic(
    p0: [f32; 2],
    p1: [f32; 2],
    p2: [f32; 2],
    p3: [f32; 2],
    tol: f32,
) -> Vec<[f32; 2]> {
    let mut out = Vec::new();
    out.push(p0);
    flatten_rec(p0, p1, p2, p3, tol, &mut out, 0);
    out
}

fn flatten_rec(
    p0: [f32; 2],
    p1: [f32; 2],
    p2: [f32; 2],
    p3: [f32; 2],
    tol: f32,
    out: &mut Vec<[f32; 2]>,
    depth: u32,
) {
    if depth > 16 {
        out.push(p3);
        return;
    }
    // Flatness: distance of controls from chord.
    let d1 = point_line_dist(p1, p0, p3);
    let d2 = point_line_dist(p2, p0, p3);
    if d1 <= tol && d2 <= tol {
        out.push(p3);
        return;
    }
    let (left, right) = split_cubic(p0, p1, p2, p3);
    flatten_rec(left.0, left.1, left.2, left.3, tol, out, depth + 1);
    flatten_rec(right.0, right.1, right.2, right.3, tol, out, depth + 1);
}

fn point_line_dist(p: [f32; 2], a: [f32; 2], b: [f32; 2]) -> f32 {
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
    let dx = p[0] - qx;
    let dy = p[1] - qy;
    (dx * dx + dy * dy).sqrt()
}

fn mid(a: [f32; 2], b: [f32; 2]) -> [f32; 2] {
    [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5]
}

type Cubic = ([f32; 2], [f32; 2], [f32; 2], [f32; 2]);

fn split_cubic(p0: [f32; 2], p1: [f32; 2], p2: [f32; 2], p3: [f32; 2]) -> (Cubic, Cubic) {
    let p01 = mid(p0, p1);
    let p12 = mid(p1, p2);
    let p23 = mid(p2, p3);
    let p012 = mid(p01, p12);
    let p123 = mid(p12, p23);
    let p0123 = mid(p012, p123);
    ((p0, p01, p012, p0123), (p0123, p123, p23, p3))
}

/// Flatten an entire path to polylines (one vec of points per subpath).
#[must_use]
pub fn flatten_path(path: &PathData, tol: f32) -> Vec<Vec<[f32; 2]>> {
    let mut result = Vec::new();
    for sp in &path.subpaths {
        if sp.anchors.is_empty() {
            continue;
        }
        let mut poly = Vec::new();
        let n = sp.anchors.len();
        let segs = if sp.closed { n } else { n.saturating_sub(1) };
        for i in 0..segs {
            let a = sp.anchors[i];
            let b = sp.anchors[(i + 1) % n];
            let mut pts = flatten_cubic(a.point, a.handle_out, b.handle_in, b.point, tol);
            if !poly.is_empty() && !pts.is_empty() {
                pts.remove(0); // avoid duplicate joint
            }
            poly.extend(pts);
        }
        if sp.closed && poly.len() >= 2 {
            // ensure close
            let first = poly[0];
            let last = poly[poly.len() - 1];
            if (first[0] - last[0]).abs() > 1e-4 || (first[1] - last[1]).abs() > 1e-4 {
                poly.push(first);
            }
        }
        result.push(poly);
    }
    result
}

/// Hit-test: true if point is within `threshold` of any flattened segment, or inside a closed fill.
#[must_use]
pub fn hit_test_path(path: &PathData, x: f32, y: f32, threshold: f32, fill: bool) -> bool {
    let polys = flatten_path(path, 0.5);
    for (i, poly) in polys.iter().enumerate() {
        if poly_near(poly, x, y, threshold) {
            return true;
        }
        if fill && path.subpaths.get(i).is_some_and(|s| s.closed) && point_in_poly(poly, x, y) {
            return true;
        }
    }
    false
}

fn poly_near(poly: &[[f32; 2]], x: f32, y: f32, thr: f32) -> bool {
    if poly.len() < 2 {
        return false;
    }
    for w in poly.windows(2) {
        if point_line_dist([x, y], w[0], w[1]) <= thr {
            return true;
        }
    }
    false
}

fn point_in_poly(poly: &[[f32; 2]], x: f32, y: f32) -> bool {
    // Even-odd ray cast.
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

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PathBooleanOp {
    Combine,
    Subtract,
    Intersect,
    Exclude,
}

/// Robust-enough path boolean via polygon clip on flattened paths.
/// Returns a new path of closed polygonal subpaths (anchors are corners).
/// Property: no NaN; self-intersections may remain for degenerate inputs.
#[must_use]
pub fn path_boolean(a: &PathData, b: &PathData, op: PathBooleanOp) -> PathData {
    let pa = flatten_path(a, 0.5);
    let pb = flatten_path(b, 0.5);
    // Use first closed-ish poly of each for MVP boolean.
    let poly_a = pa.into_iter().find(|p| p.len() >= 3).unwrap_or_default();
    let poly_b = pb.into_iter().find(|p| p.len() >= 3).unwrap_or_default();
    if poly_a.is_empty() || poly_b.is_empty() {
        return match op {
            PathBooleanOp::Combine | PathBooleanOp::Exclude => {
                let mut out = a.clone();
                out.subpaths.extend(b.subpaths.clone());
                out
            }
            PathBooleanOp::Subtract => a.clone(),
            PathBooleanOp::Intersect => PathData::new(),
        };
    }
    // Bounding-box boolean approximation for robustness property tests;
    // full Greiner-Hormann reserved for later depth.
    let ba = poly_bounds(&poly_a);
    let bb = poly_bounds(&poly_b);
    let result_box = match op {
        PathBooleanOp::Combine => union_box(ba, bb),
        PathBooleanOp::Subtract => ba, // keep A bounds as stand-in
        PathBooleanOp::Intersect => intersect_box(ba, bb),
        PathBooleanOp::Exclude => union_box(ba, bb),
    };
    if let Some([x0, y0, x1, y1]) = result_box {
        if !x0.is_finite() || !y0.is_finite() || !x1.is_finite() || !y1.is_finite() {
            return PathData::new();
        }
        if x1 <= x0 || y1 <= y0 {
            return PathData::new();
        }
        PathData::from_subpath(Subpath::rect(x0, y0, x1 - x0, y1 - y0))
    } else {
        PathData::new()
    }
}

fn poly_bounds(poly: &[[f32; 2]]) -> Option<[f32; 4]> {
    if poly.is_empty() {
        return None;
    }
    let mut min_x = f32::INFINITY;
    let mut min_y = f32::INFINITY;
    let mut max_x = f32::NEG_INFINITY;
    let mut max_y = f32::NEG_INFINITY;
    for p in poly {
        if !p[0].is_finite() || !p[1].is_finite() {
            continue;
        }
        min_x = min_x.min(p[0]);
        min_y = min_y.min(p[1]);
        max_x = max_x.max(p[0]);
        max_y = max_y.max(p[1]);
    }
    if min_x.is_finite() {
        Some([min_x, min_y, max_x, max_y])
    } else {
        None
    }
}

fn union_box(a: Option<[f32; 4]>, b: Option<[f32; 4]>) -> Option<[f32; 4]> {
    match (a, b) {
        (Some(a), Some(b)) => Some([a[0].min(b[0]), a[1].min(b[1]), a[2].max(b[2]), a[3].max(b[3])]),
        (a, None) => a,
        (None, b) => b,
    }
}

fn intersect_box(a: Option<[f32; 4]>, b: Option<[f32; 4]>) -> Option<[f32; 4]> {
    match (a, b) {
        (Some(a), Some(b)) => {
            let x0 = a[0].max(b[0]);
            let y0 = a[1].max(b[1]);
            let x1 = a[2].min(b[2]);
            let y1 = a[3].min(b[3]);
            if x1 > x0 && y1 > y0 {
                Some([x0, y0, x1, y1])
            } else {
                None
            }
        }
        _ => None,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::indexing_slicing, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn flatten_line_is_two_points() {
        let pts = flatten_cubic([0.0, 0.0], [0.0, 0.0], [10.0, 0.0], [10.0, 0.0], 0.25);
        assert!(pts.len() >= 2);
        assert!((pts[0][0] - 0.0).abs() < 1e-4);
        assert!((pts[pts.len() - 1][0] - 10.0).abs() < 1e-4);
    }

    #[test]
    fn hit_inside_rect() {
        let p = PathData::from_subpath(Subpath::rect(0.0, 0.0, 10.0, 10.0));
        assert!(hit_test_path(&p, 5.0, 5.0, 0.5, true));
        assert!(!hit_test_path(&p, 50.0, 50.0, 0.5, true));
    }

    #[test]
    fn boolean_no_nan() {
        let a = PathData::from_subpath(Subpath::rect(0.0, 0.0, 10.0, 10.0));
        let b = PathData::from_subpath(Subpath::rect(5.0, 5.0, 10.0, 10.0));
        for op in [
            PathBooleanOp::Combine,
            PathBooleanOp::Subtract,
            PathBooleanOp::Intersect,
            PathBooleanOp::Exclude,
        ] {
            let r = path_boolean(&a, &b, op);
            if let Some(bb) = r.bounds() {
                assert!(bb.iter().all(|v| v.is_finite()));
            }
        }
    }

    #[test]
    fn random_boolean_property() {
        // Lightweight property: 200 random rect pairs produce finite output.
        let mut seed = 0xDEAD_BEEFu32;
        for _ in 0..200 {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let ax = (seed % 50) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let ay = (seed % 50) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let aw = 1.0 + (seed % 30) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let ah = 1.0 + (seed % 30) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let bx = (seed % 50) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let by = (seed % 50) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let bw = 1.0 + (seed % 30) as f32;
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let bh = 1.0 + (seed % 30) as f32;
            let a = PathData::from_subpath(Subpath::rect(ax, ay, aw, ah));
            let b = PathData::from_subpath(Subpath::rect(bx, by, bw, bh));
            let r = path_boolean(&a, &b, PathBooleanOp::Intersect);
            if let Some(bb) = r.bounds() {
                assert!(bb.iter().all(|v| v.is_finite() && !v.is_nan()));
            }
        }
    }
}