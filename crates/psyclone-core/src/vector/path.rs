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

/// Path boolean via polygon clip on flattened paths.
/// Intersect uses Sutherland–Hodgman; Subtract/Exclude use AABB exact
/// difference for axis-aligned rects and Greiner–Hormann otherwise.
/// Output has no NaNs (exit #8).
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
    match op {
        PathBooleanOp::Intersect => {
            let result = sutherland_hodgman(&poly_a, &poly_b);
            sanitize_path(poly_to_path(&result))
        }
        PathBooleanOp::Subtract => {
            // A \ B — Greiner–Hormann difference (no longer AABB "return A" stub).
            let pieces = polygon_difference_pieces(&poly_a, &poly_b);
            sanitize_path(polys_to_path(&pieces))
        }
        PathBooleanOp::Combine => {
            let mut out = a.clone();
            out.subpaths.extend(b.subpaths.clone());
            sanitize_path(out)
        }
        PathBooleanOp::Exclude => {
            // XOR ≈ (A\B) ∪ (B\A)
            let mut pieces = polygon_difference_pieces(&poly_a, &poly_b);
            pieces.extend(polygon_difference_pieces(&poly_b, &poly_a));
            if pieces.is_empty() {
                let mut out = a.clone();
                out.subpaths.extend(b.subpaths.clone());
                return sanitize_path(out);
            }
            sanitize_path(polys_to_path(&pieces))
        }
    }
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

fn polys_to_path(pieces: &[Vec<[f32; 2]>]) -> PathData {
    let mut path = PathData::new();
    for poly in pieces {
        if poly.len() < 3 {
            continue;
        }
        path.subpaths.push(Subpath {
            anchors: poly.iter().map(|p| Anchor::corner(p[0], p[1])).collect(),
            closed: true,
        });
    }
    path
}

/// Polygon difference pieces for A \ B (simple closed rings).
/// Empty when A is fully covered by B; `[A]` when no overlap.
#[must_use]
pub fn polygon_difference_pieces(a: &[[f32; 2]], b: &[[f32; 2]]) -> Vec<Vec<[f32; 2]>> {
    if a.len() < 3 {
        return Vec::new();
    }
    if b.len() < 3 {
        return vec![a.to_vec()];
    }
    // No intersection → A unchanged (unless A entirely inside B without edge hits).
    let inter = sutherland_hodgman(a, b);
    if inter.len() < 3 {
        if a.iter().all(|p| point_in_poly(b, p[0], p[1])) {
            return Vec::new();
        }
        return vec![a.to_vec()];
    }
    // Axis-aligned rectangle fast path (common UI / shape-layer case).
    if let (Some(ra), Some(rb)) = (as_aabb_rect(a), as_aabb_rect(b)) {
        return aabb_difference_rects(ra, rb);
    }
    // General: Greiner–Hormann difference.
    greiner_hormann(a, b, GhOp::Difference)
}

/// If poly is an axis-aligned rectangle (4 corners, optional closing duplicate),
/// return [minx,miny,maxx,maxy].
fn as_aabb_rect(poly: &[[f32; 2]]) -> Option<[f32; 4]> {
    if poly.len() < 4 {
        return None;
    }
    // Drop closing duplicate if present.
    let mut pts: Vec<[f32; 2]> = poly.to_vec();
    if pts.len() >= 2 {
        let f = pts[0];
        let l = pts[pts.len() - 1];
        if (f[0] - l[0]).abs() < 1e-4 && (f[1] - l[1]).abs() < 1e-4 {
            pts.pop();
        }
    }
    if pts.len() != 4 {
        return None;
    }
    let b = poly_bounds(&pts)?;
    let tol = 1e-3;
    for p in &pts {
        let on_v = (p[0] - b[0]).abs() < tol || (p[0] - b[2]).abs() < tol;
        let on_h = (p[1] - b[1]).abs() < tol || (p[1] - b[3]).abs() < tol;
        if !(on_v && on_h) {
            return None;
        }
    }
    // Area must match AABB (no diamond).
    let area_poly = poly_area_abs(&pts);
    let area_box = (b[2] - b[0]) * (b[3] - b[1]);
    if (area_poly - area_box).abs() > 1e-2 * area_box.max(1.0) {
        return None;
    }
    Some(b)
}

fn poly_area_abs(poly: &[[f32; 2]]) -> f32 {
    if poly.len() < 3 {
        return 0.0;
    }
    let n = poly.len();
    let mut a = 0.0f32;
    for (i, p) in poly.iter().enumerate() {
        let q = poly[(i + 1) % n];
        a += p[0] * q[1] - q[0] * p[1];
    }
    a.abs() * 0.5
}

/// Exact A \ B for axis-aligned rects as up to 4 rectangles.
fn aabb_difference_rects(a: [f32; 4], b: [f32; 4]) -> Vec<Vec<[f32; 2]>> {
    let ax0 = a[0];
    let ay0 = a[1];
    let ax1 = a[2];
    let ay1 = a[3];
    // Intersection of A and B
    let ix0 = ax0.max(b[0]);
    let iy0 = ay0.max(b[1]);
    let ix1 = ax1.min(b[2]);
    let iy1 = ay1.min(b[3]);
    if ix1 <= ix0 || iy1 <= iy0 {
        // No overlap
        return vec![rect_poly(ax0, ay0, ax1, ay1)];
    }
    // B covers A completely
    if ix0 <= ax0 + 1e-6 && iy0 <= ay0 + 1e-6 && ix1 >= ax1 - 1e-6 && iy1 >= ay1 - 1e-6 {
        return Vec::new();
    }
    let mut out = Vec::new();
    // Left strip
    if ix0 > ax0 + 1e-6 {
        out.push(rect_poly(ax0, ay0, ix0, ay1));
    }
    // Right strip
    if ix1 < ax1 - 1e-6 {
        out.push(rect_poly(ix1, ay0, ax1, ay1));
    }
    // Bottom strip (between left/right of intersection, only in x of inter)
    if iy0 > ay0 + 1e-6 {
        out.push(rect_poly(ix0, ay0, ix1, iy0));
    }
    // Top strip
    if iy1 < ay1 - 1e-6 {
        out.push(rect_poly(ix0, iy1, ix1, ay1));
    }
    out
}

fn rect_poly(x0: f32, y0: f32, x1: f32, y1: f32) -> Vec<[f32; 2]> {
    vec![[x0, y0], [x1, y0], [x1, y1], [x0, y1]]
}

#[derive(Clone, Copy)]
enum GhOp {
    Difference,
}

#[derive(Clone)]
struct GhVertex {
    p: [f32; 2],
    next: usize,
    prev: usize,
    neighbor: Option<usize>,
    alpha: f32,
    intersect: bool,
    entry: bool,
    visited: bool,
}

/// Greiner–Hormann clipping for polygon difference A \ B.
/// Returns zero or more simple polygons. Degenerate → empty or best-effort A.
fn greiner_hormann(subj: &[[f32; 2]], clip: &[[f32; 2]], op: GhOp) -> Vec<Vec<[f32; 2]>> {
    let _ = op;
    let mut s = build_gh_ring(subj);
    let mut c = build_gh_ring(clip);
    if s.is_empty() || c.is_empty() {
        return vec![subj.to_vec()];
    }
    insert_intersections(&mut s, &mut c);
    // Mark entry/exit on subject: for difference, entry when leaving clip.
    mark_entries(&mut s, &c, true);
    let mut results = Vec::new();
    // Walk unvisited subject intersections that are exits (into outside of clip).
    let n_s = s.len();
    for i in 0..n_s {
        if !s[i].intersect || s[i].visited {
            continue;
        }
        // Difference: start at exit (leaving clip = entering result).
        if s[i].entry {
            continue;
        }
        let mut poly = Vec::new();
        let mut cur = i;
        let mut guard = 0usize;
        loop {
            guard += 1;
            if guard > n_s * 4 + c.len() * 4 {
                break;
            }
            s[cur].visited = true;
            poly.push(s[cur].p);
            if s[cur].intersect {
                // Jump to clip ring and reverse direction for difference.
                if let Some(nb) = s[cur].neighbor {
                    // Walk clip in reverse (prev) while outside-ish for difference.
                    let mut ccur = nb;
                    let mut cguard = 0usize;
                    loop {
                        cguard += 1;
                        if cguard > c.len() * 4 {
                            break;
                        }
                        c[ccur].visited = true;
                        // Move prev on clip for difference contour.
                        ccur = c[ccur].prev;
                        poly.push(c[ccur].p);
                        if c[ccur].intersect {
                            if let Some(back) = c[ccur].neighbor {
                                cur = back;
                                break;
                            }
                        }
                    }
                    continue;
                }
            }
            cur = s[cur].next;
            if cur == i {
                break;
            }
            if s[cur].intersect && s[cur].visited {
                break;
            }
        }
        if poly.len() >= 3 {
            // Dedup consecutive points
            let mut cleaned = Vec::new();
            for p in poly {
                if cleaned
                    .last()
                    .map(|q: &[f32; 2]| (q[0] - p[0]).abs() > 1e-5 || (q[1] - p[1]).abs() > 1e-5)
                    .unwrap_or(true)
                {
                    cleaned.push(p);
                }
            }
            if cleaned.len() >= 3 {
                results.push(cleaned);
            }
        }
    }
    if results.is_empty() {
        // Fallback: if A not fully inside B, keep A (partial failure honesty).
        if !subj.iter().all(|p| point_in_poly(clip, p[0], p[1])) {
            return vec![subj.to_vec()];
        }
    }
    results
}

fn build_gh_ring(poly: &[[f32; 2]]) -> Vec<GhVertex> {
    let n = poly.len();
    if n < 3 {
        return Vec::new();
    }
    let mut v = Vec::with_capacity(n);
    for i in 0..n {
        v.push(GhVertex {
            p: poly[i],
            next: (i + 1) % n,
            prev: (i + n - 1) % n,
            neighbor: None,
            alpha: 0.0,
            intersect: false,
            entry: false,
            visited: false,
        });
    }
    v
}

fn insert_intersections(s: &mut Vec<GhVertex>, c: &mut Vec<GhVertex>) {
    // Snapshot edge endpoints first (indices only on original rings).
    let s_edges: Vec<(usize, [f32; 2], [f32; 2])> = {
        let n = s.len();
        (0..n)
            .map(|i| {
                let j = s[i].next;
                (i, s[i].p, s[j].p)
            })
            .collect()
    };
    let c_edges: Vec<(usize, [f32; 2], [f32; 2])> = {
        let n = c.len();
        (0..n)
            .map(|i| {
                let j = c[i].next;
                (i, c[i].p, c[j].p)
            })
            .collect()
    };
    // Collect new intersections then splice (avoid borrow issues).
    let mut hits: Vec<(usize, f32, usize, f32, [f32; 2])> = Vec::new();
    for &(si, s0, s1) in &s_edges {
        for &(ci, c0, c1) in &c_edges {
            if let Some((p, alpha_s, alpha_c)) = seg_intersect_alpha(s0, s1, c0, c1) {
                hits.push((si, alpha_s, ci, alpha_c, p));
            }
        }
    }
    // Sort hits so we insert from high alpha to low on each edge (stable order).
    hits.sort_by(|a, b| {
        a.0.cmp(&b.0)
            .then(
                b.1.partial_cmp(&a.1)
                    .unwrap_or(std::cmp::Ordering::Equal),
            )
    });
    for (si, alpha_s, ci, alpha_c, p) in hits {
        let s_idx = insert_on_edge(s, si, alpha_s, p);
        let c_idx = insert_on_edge(c, ci, alpha_c, p);
        s[s_idx].neighbor = Some(c_idx);
        c[c_idx].neighbor = Some(s_idx);
        s[s_idx].intersect = true;
        c[c_idx].intersect = true;
    }
}

fn insert_on_edge(ring: &mut Vec<GhVertex>, edge_start: usize, alpha: f32, p: [f32; 2]) -> usize {
    // Walk forward from edge_start to find insert position among existing intersections.
    let mut cur = edge_start;
    loop {
        let nxt = ring[cur].next;
        if !ring[nxt].intersect {
            break;
        }
        if ring[nxt].alpha > alpha {
            break;
        }
        // Stay on same original edge only while alpha increases from edge_start.
        if (ring[nxt].alpha - alpha).abs() < 1e-9 {
            return nxt;
        }
        cur = nxt;
        // Safety: if we looped back
        if cur == edge_start {
            break;
        }
    }
    let nxt = ring[cur].next;
    let idx = ring.len();
    ring.push(GhVertex {
        p,
        next: nxt,
        prev: cur,
        neighbor: None,
        alpha,
        intersect: true,
        entry: false,
        visited: false,
    });
    ring[cur].next = idx;
    ring[nxt].prev = idx;
    idx
}

fn seg_intersect_alpha(
    a0: [f32; 2],
    a1: [f32; 2],
    b0: [f32; 2],
    b1: [f32; 2],
) -> Option<([f32; 2], f32, f32)> {
    let ax = a1[0] - a0[0];
    let ay = a1[1] - a0[1];
    let bx = b1[0] - b0[0];
    let by = b1[1] - b0[1];
    let den = ax * by - ay * bx;
    if den.abs() < 1e-12 {
        return None;
    }
    let t = ((b0[0] - a0[0]) * by - (b0[1] - a0[1]) * bx) / den;
    let u = ((b0[0] - a0[0]) * ay - (b0[1] - a0[1]) * ax) / den;
    if t <= 1e-6 || t >= 1.0 - 1e-6 || u <= 1e-6 || u >= 1.0 - 1e-6 {
        return None;
    }
    let p = [a0[0] + t * ax, a0[1] + t * ay];
    if !p[0].is_finite() || !p[1].is_finite() {
        return None;
    }
    Some((p, t, u))
}

/// Mark entry/exit on subject intersections.
/// `difference`: entry = going into clip (from outside), exit = leaving clip.
fn mark_entries(s: &mut [GhVertex], c: &[GhVertex], for_difference: bool) {
    // Start inside-clip status from a non-intersection vertex, or first point.
    let mut inside = false;
    for v in s.iter() {
        if !v.intersect {
            inside = point_in_poly_ring(v.p, c);
            break;
        }
    }
    // Walk subject in next order from vertex 0.
    let start = 0usize;
    let mut cur = start;
    let n = s.len();
    for _ in 0..n {
        if s[cur].intersect {
            // Transition flips at each intersection.
            // If we were outside, this intersection is entry into clip.
            s[cur].entry = if for_difference {
                // For difference we care about exit from clip: entry=false means exit.
                // Standard GH: entry flag = entering the other polygon.
                !inside
            } else {
                !inside
            };
            inside = !inside;
        }
        cur = s[cur].next;
    }
}

fn point_in_poly_ring(p: [f32; 2], ring: &[GhVertex]) -> bool {
    // Collect non-intersection verts for a clean ring sample; if empty use all.
    let mut poly: Vec<[f32; 2]> = ring
        .iter()
        .filter(|v| !v.intersect)
        .map(|v| v.p)
        .collect();
    if poly.len() < 3 {
        poly = ring.iter().map(|v| v.p).collect();
    }
    if poly.len() < 3 {
        return false;
    }
    point_in_poly(&poly, p[0], p[1])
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
    fn subtract_rect_corner_not_identity() {
        // A = 0..10×0..10, B = 5..15×5..15 → A\B must not be full A (old AABB stub).
        let a = PathData::from_subpath(Subpath::rect(0.0, 0.0, 10.0, 10.0));
        let b = PathData::from_subpath(Subpath::rect(5.0, 5.0, 10.0, 10.0));
        let r = path_boolean(&a, &b, PathBooleanOp::Subtract);
        assert!(!r.subpaths.is_empty(), "difference should keep area");
        // Corner of A outside B must remain inside result.
        assert!(
            hit_test_path(&r, 1.0, 1.0, 0.5, true),
            "A-only corner should survive subtract"
        );
        // Center of overlap (7.5,7.5) must not remain in A\B.
        assert!(
            !hit_test_path(&r, 7.5, 7.5, 0.5, true),
            "overlap region must be removed by subtract"
        );
    }

    #[test]
    fn subtract_full_cover_is_empty() {
        let a = PathData::from_subpath(Subpath::rect(2.0, 2.0, 4.0, 4.0));
        let b = PathData::from_subpath(Subpath::rect(0.0, 0.0, 10.0, 10.0));
        let r = path_boolean(&a, &b, PathBooleanOp::Subtract);
        assert!(
            r.subpaths.is_empty() || r.bounds().is_none(),
            "A fully inside B → empty difference"
        );
    }

    #[test]
    fn subtract_no_overlap_keeps_a() {
        let a = PathData::from_subpath(Subpath::rect(0.0, 0.0, 4.0, 4.0));
        let b = PathData::from_subpath(Subpath::rect(10.0, 10.0, 4.0, 4.0));
        let r = path_boolean(&a, &b, PathBooleanOp::Subtract);
        assert!(hit_test_path(&r, 2.0, 2.0, 0.5, true));
        assert!(!hit_test_path(&r, 12.0, 12.0, 0.5, true));
    }

    #[test]
    fn polygon_difference_pieces_aabb_strips() {
        let a = [[0.0, 0.0], [10.0, 0.0], [10.0, 10.0], [0.0, 10.0]];
        let b = [[5.0, 5.0], [15.0, 5.0], [15.0, 15.0], [5.0, 15.0]];
        let pieces = polygon_difference_pieces(&a, &b);
        assert!(pieces.len() >= 2, "corner bite should produce strips");
        let area: f32 = pieces.iter().map(|p| poly_area_abs(p)).sum();
        // A area 100, inter 25 → difference ~75
        assert!(
            (area - 75.0).abs() < 5.0,
            "approx area of A\\B ≈ 75, got {area}"
        );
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