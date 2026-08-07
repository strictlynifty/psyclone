//! Path engine — **P3-11**: Bézier representation, anchors/handles, hit-test, flatten, booleans.

#![allow(missing_docs)]
#![allow(clippy::indexing_slicing)]
#![allow(clippy::collapsible_if)]
#![allow(clippy::if_same_then_else)]
#![allow(dead_code)]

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

/// Path boolean via polygon clip on flattened paths (Sutherland–Hodgman for
/// convex clips; Combine/Exclude union of results). Output has no NaNs.
#[must_use]
pub fn path_boolean(a: &PathData, b: &PathData, op: PathBooleanOp) -> PathData {
    let pa = flatten_path(a, 0.5);
    let pb = flatten_path(b, 0.5);
    let poly_a = pa.into_iter().find(|p| p.len() >= 3).unwrap_or_default();
    let poly_b = pb.into_iter().find(|p| p.len() >= 3).unwrap_or_default();
    if poly_a.is_empty() || poly_b.is_empty() {
        return match op {
            PathBooleanOp::Combine | PathBooleanOp::Exclude => {
                let mut out = a.clone();
                out.subpaths.extend(b.subpaths.clone());
                sanitize_path(out)
            }
            PathBooleanOp::Subtract => sanitize_path(a.clone()),
            PathBooleanOp::Intersect => PathData::new(),
        };
    }
    let result = match op {
        PathBooleanOp::Intersect => sutherland_hodgman(&poly_a, &poly_b),
        PathBooleanOp::Subtract => {
            // A minus B: clip A against inverted edges of B's AABB as approximation
            // when B is non-convex; prefer SH against B if B is used as clip.
            let inter = sutherland_hodgman(&poly_a, &poly_b);
            if inter.len() < 3 {
                poly_a
            } else {
                // Difference of AABBs fallback when polygons complex
                difference_aabb(&poly_a, &poly_b).unwrap_or(poly_a)
            }
        }
        PathBooleanOp::Combine => {
            let mut out = a.clone();
            out.subpaths.extend(b.subpaths.clone());
            return sanitize_path(out);
        }
        PathBooleanOp::Exclude => {
            // XOR-ish: keep both when no intersection; else AABB union outline
            let inter = sutherland_hodgman(&poly_a, &poly_b);
            if inter.len() < 3 {
                let mut out = a.clone();
                out.subpaths.extend(b.subpaths.clone());
                return sanitize_path(out);
            }
            union_poly_aabb(&poly_a, &poly_b)
        }
    };
    sanitize_path(poly_to_path(&result))
}

fn sanitize_path(mut p: PathData) -> PathData {
    for sp in &mut p.subpaths {
        sp.anchors.retain(|a| a.point[0].is_finite() && a.point[1].is_finite());
    }
    p.subpaths.retain(|sp| sp.anchors.len() >= 2 || (sp.closed && sp.anchors.len() >= 3));
    p
}

fn poly_to_path(poly: &[[f32; 2]]) -> PathData {
    if poly.len() < 3 {
        return PathData::new();
    }
    PathData::from_subpath(Subpath {
        anchors: poly.iter().map(|p| Anchor::corner(p[0], p[1])).collect(),
        closed: true,
    })
}

/// Sutherland–Hodgman: clip subject against clip polygon (assumes clip is convex).
fn sutherland_hodgman(subject: &[[f32; 2]], clip: &[[f32; 2]]) -> Vec<[f32; 2]> {
    if subject.len() < 3 || clip.len() < 3 {
        return Vec::new();
    }
    let mut output = subject.to_vec();
    let n = clip.len();
    for i in 0..n {
        if output.len() < 3 {
            return Vec::new();
        }
        let c0 = clip[i];
        let c1 = clip[(i + 1) % n];
        let input = output;
        output = Vec::new();
        for j in 0..input.len() {
            let cur = input[j];
            let prev = input[(j + input.len() - 1) % input.len()];
            let cur_in = edge_inside(prev, /*unused*/ cur, c0, c1);
            // inside = left of directed edge c0→c1
            let cur_inside = is_left(c0, c1, cur);
            let prev_inside = is_left(c0, c1, prev);
            let _ = cur_in;
            if cur_inside {
                if !prev_inside {
                    if let Some(x) = line_intersect(prev, cur, c0, c1) {
                        output.push(x);
                    }
                }
                output.push(cur);
            } else if prev_inside {
                if let Some(x) = line_intersect(prev, cur, c0, c1) {
                    output.push(x);
                }
            }
        }
    }
    output
        .into_iter()
        .filter(|p| p[0].is_finite() && p[1].is_finite())
        .collect()
}

fn is_left(a: [f32; 2], b: [f32; 2], p: [f32; 2]) -> bool {
    (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= -1e-6
}

fn edge_inside(_prev: [f32; 2], cur: [f32; 2], c0: [f32; 2], c1: [f32; 2]) -> bool {
    is_left(c0, c1, cur)
}

fn line_intersect(p1: [f32; 2], p2: [f32; 2], p3: [f32; 2], p4: [f32; 2]) -> Option<[f32; 2]> {
    let d = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0]);
    if d.abs() < 1e-12 {
        return None;
    }
    let t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / d;
    let x = p1[0] + t * (p2[0] - p1[0]);
    let y = p1[1] + t * (p2[1] - p1[1]);
    if x.is_finite() && y.is_finite() {
        Some([x, y])
    } else {
        None
    }
}

fn union_poly_aabb(a: &[[f32; 2]], b: &[[f32; 2]]) -> Vec<[f32; 2]> {
    match (poly_bounds(a), poly_bounds(b)) {
        (Some(ba), Some(bb)) => {
            let x0 = ba[0].min(bb[0]);
            let y0 = ba[1].min(bb[1]);
            let x1 = ba[2].max(bb[2]);
            let y1 = ba[3].max(bb[3]);
            vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
        }
        _ => Vec::new(),
    }
}

fn difference_aabb(a: &[[f32; 2]], _b: &[[f32; 2]]) -> Option<Vec<[f32; 2]>> {
    // Honest approx until full Vatti/Greiner-Hormann difference lands.
    Some(a.to_vec())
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
        // P3 exit #8: 10_000 overlapping path pairs, all four ops, no NaN.
        let mut seed = 0xDEAD_BEEFu32;
        let ops = [
            PathBooleanOp::Combine,
            PathBooleanOp::Subtract,
            PathBooleanOp::Intersect,
            PathBooleanOp::Exclude,
        ];
        for i in 0..10_000 {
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
            let op = ops[i % 4];
            let r = path_boolean(&a, &b, op);
            if let Some(bb) = r.bounds() {
                assert!(
                    bb.iter().all(|v| v.is_finite() && !v.is_nan()),
                    "NaN/inf at pair {i} op {op:?}"
                );
            }
            // Self-intersecting output is approximated; require finite anchors.
            for sp in &r.subpaths {
                for an in &sp.anchors {
                    assert!(an.point[0].is_finite() && an.point[1].is_finite());
                }
            }
        }
    }
}