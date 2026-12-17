//! Snapping engine — **P2-30**, `01` §1, `02` §6.4.
//!
//! Priority: Guides > Layer edges > Grid > Document bounds.

#![allow(missing_docs)]

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SnapTarget {
    Guide,
    LayerEdge,
    Grid,
    DocumentBounds,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct SnapResult {
    pub x: f32,
    pub y: f32,
    pub snapped_x: Option<SnapTarget>,
    pub snapped_y: Option<SnapTarget>,
}

#[derive(Debug, Clone)]
pub struct SnapContext {
    pub guides_x: Vec<f32>,
    pub guides_y: Vec<f32>,
    pub layer_edges_x: Vec<f32>,
    pub layer_edges_y: Vec<f32>,
    pub grid_spacing: f32,
    pub doc_width: f32,
    pub doc_height: f32,
    pub threshold_doc: f32,
    pub enable_guides: bool,
    pub enable_layers: bool,
    pub enable_grid: bool,
    pub enable_bounds: bool,
}

impl Default for SnapContext {
    fn default() -> Self {
        Self {
            guides_x: Vec::new(),
            guides_y: Vec::new(),
            layer_edges_x: Vec::new(),
            layer_edges_y: Vec::new(),
            grid_spacing: 32.0,
            doc_width: 0.0,
            doc_height: 0.0,
            threshold_doc: 8.0,
            enable_guides: true,
            enable_layers: true,
            enable_grid: true,
            enable_bounds: true,
        }
    }
}

/// Snap a document-space point.
#[must_use]
pub fn snap_point(ctx: &SnapContext, x: f32, y: f32) -> SnapResult {
    let (nx, tx) = snap_axis_x(ctx, x);
    let (ny, ty) = snap_axis_y(ctx, y);
    SnapResult {
        x: nx,
        y: ny,
        snapped_x: tx,
        snapped_y: ty,
    }
}

fn snap_axis_x(ctx: &SnapContext, v: f32) -> (f32, Option<SnapTarget>) {
    let mut cands: Vec<(i32, f32, SnapTarget)> = Vec::new();
    if ctx.enable_guides {
        for &g in &ctx.guides_x {
            cands.push((0, g, SnapTarget::Guide));
        }
    }
    if ctx.enable_layers {
        for &e in &ctx.layer_edges_x {
            cands.push((1, e, SnapTarget::LayerEdge));
        }
    }
    if ctx.enable_bounds {
        cands.push((3, 0.0, SnapTarget::DocumentBounds));
        cands.push((3, ctx.doc_width, SnapTarget::DocumentBounds));
    }
    if ctx.enable_grid && ctx.grid_spacing > 0.0 {
        let g = (v / ctx.grid_spacing).round() * ctx.grid_spacing;
        cands.push((2, g, SnapTarget::Grid));
    }
    pick_best(v, ctx.threshold_doc, &cands)
}

fn snap_axis_y(ctx: &SnapContext, v: f32) -> (f32, Option<SnapTarget>) {
    let mut cands: Vec<(i32, f32, SnapTarget)> = Vec::new();
    if ctx.enable_guides {
        for &g in &ctx.guides_y {
            cands.push((0, g, SnapTarget::Guide));
        }
    }
    if ctx.enable_layers {
        for &e in &ctx.layer_edges_y {
            cands.push((1, e, SnapTarget::LayerEdge));
        }
    }
    if ctx.enable_bounds {
        cands.push((3, 0.0, SnapTarget::DocumentBounds));
        cands.push((3, ctx.doc_height, SnapTarget::DocumentBounds));
    }
    if ctx.enable_grid && ctx.grid_spacing > 0.0 {
        let g = (v / ctx.grid_spacing).round() * ctx.grid_spacing;
        cands.push((2, g, SnapTarget::Grid));
    }
    pick_best(v, ctx.threshold_doc, &cands)
}

/// Priority rank lower is better; among equal rank, nearer wins.
fn pick_best(v: f32, thr: f32, cands: &[(i32, f32, SnapTarget)]) -> (f32, Option<SnapTarget>) {
    let mut best: Option<(i32, f32, f32, SnapTarget)> = None; // rank, dist, value, target
    for &(rank, c, t) in cands {
        let d = (v - c).abs();
        if d > thr {
            continue;
        }
        let better = match best {
            None => true,
            Some((br, bd, _, _)) => rank < br || (rank == br && d < bd),
        };
        if better {
            best = Some((rank, d, c, t));
        }
    }
    match best {
        Some((_, _, c, t)) => (c, Some(t)),
        None => (v, None),
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    #[test]
    fn snaps_to_guide() {
        let ctx = SnapContext {
            guides_x: vec![100.0],
            threshold_doc: 5.0,
            ..Default::default()
        };
        let r = snap_point(&ctx, 102.0, 50.0);
        assert!((r.x - 100.0).abs() < 1e-6);
        assert_eq!(r.snapped_x, Some(SnapTarget::Guide));
    }

    #[test]
    fn guide_beats_grid() {
        let ctx = SnapContext {
            guides_x: vec![100.0],
            grid_spacing: 32.0,
            threshold_doc: 10.0,
            ..Default::default()
        };
        // 96 is grid, 100 is guide — closer to 98 should still prefer guide if within thr of both
        let r = snap_point(&ctx, 99.0, 0.0);
        assert_eq!(r.snapped_x, Some(SnapTarget::Guide));
    }
}
