//! Dirty-rect propagation — **P1-18**, `05` §8.3, §8.6.
//!
//! Tracks which document rects need re-composite per layer. Union + expand for
//! effect radius; pass-through groups push dirty to the parent frame.

use psyclone_protocol::{DocRect, LayerId};
use hashbrown::HashMap;

/// Per-layer dirty set (document space, level 0).
#[derive(Debug, Clone, Default)]
pub struct DirtySet {
    /// layer → union of dirty rects
    rects: HashMap<LayerId, DocRect>,
}

impl DirtySet {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Mark a rect dirty on a layer (union with existing).
    pub fn mark(&mut self, layer: LayerId, r: DocRect) {
        if r.width <= 0 || r.height <= 0 {
            return;
        }
        self.rects
            .entry(layer)
            .and_modify(|e| *e = union_rect(*e, r))
            .or_insert(r);
    }

    /// Take and clear one layer's dirty rect.
    pub fn take(&mut self, layer: LayerId) -> Option<DocRect> {
        self.rects.remove(&layer)
    }

    #[must_use]
    pub fn get(&self, layer: LayerId) -> Option<DocRect> {
        self.rects.get(&layer).copied()
    }

    /// Union of all dirty rects (for full-frame present).
    #[must_use]
    pub fn union_all(&self) -> Option<DocRect> {
        let mut it = self.rects.values().copied();
        let first = it.next()?;
        Some(it.fold(first, union_rect))
    }

    /// Intersect each dirty with the viewport; drop empty.
    pub fn clip_to_viewport(&mut self, viewport: DocRect) {
        self.rects.retain(|_, r| {
            if let Some(i) = intersect_rect(*r, viewport) {
                *r = i;
                true
            } else {
                false
            }
        });
    }

    /// Expand one layer's dirty rect using style write-expand (05 section 8.4 / P3-02).
    pub fn expand_layer_style(&mut self, layer: LayerId, style: &crate::style::LayerStyle) {
        let radius = crate::style::write_expand_px(style);
        if radius <= 0 {
            return;
        }
        if let Some(r) = self.rects.get_mut(&layer) {
            *r = expand_rect(*r, radius);
        }
    }

    /// Expand every rect by `radius` (feather / effect spread).
    pub fn expand_all(&mut self, radius: i32) {
        if radius <= 0 {
            return;
        }
        for r in self.rects.values_mut() {
            *r = expand_rect(*r, radius);
        }
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.rects.is_empty()
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.rects.len()
    }

    pub fn clear(&mut self) {
        self.rects.clear();
    }

    pub fn layers(&self) -> impl Iterator<Item = LayerId> + '_ {
        self.rects.keys().copied()
    }
}

/// Axis-aligned union.
#[must_use]
pub fn union_rect(a: DocRect, b: DocRect) -> DocRect {
    if a.width <= 0 || a.height <= 0 {
        return b;
    }
    if b.width <= 0 || b.height <= 0 {
        return a;
    }
    let x0 = a.x.min(b.x);
    let y0 = a.y.min(b.y);
    let x1 = (a.x + a.width).max(b.x + b.width);
    let y1 = (a.y + a.height).max(b.y + b.height);
    DocRect {
        x: x0,
        y: y0,
        width: x1 - x0,
        height: y1 - y0,
    }
}

/// Intersection, or `None` if empty.
#[must_use]
pub fn intersect_rect(a: DocRect, b: DocRect) -> Option<DocRect> {
    let x0 = a.x.max(b.x);
    let y0 = a.y.max(b.y);
    let x1 = (a.x + a.width).min(b.x + b.width);
    let y1 = (a.y + a.height).min(b.y + b.height);
    if x1 <= x0 || y1 <= y0 {
        None
    } else {
        Some(DocRect {
            x: x0,
            y: y0,
            width: x1 - x0,
            height: y1 - y0,
        })
    }
}

/// Expand by radius on all sides (clamped at 0 origin side only by caller canvas).
#[must_use]
pub fn expand_rect(r: DocRect, radius: i32) -> DocRect {
    DocRect {
        x: r.x - radius,
        y: r.y - radius,
        width: r.width + radius * 2,
        height: r.height + radius * 2,
    }
}

/// Snap a rect outward to `tile_size` grid (for atlas upload).
#[must_use]
pub fn snap_to_tiles(r: DocRect, tile_size: i32) -> DocRect {
    if tile_size <= 0 || r.width <= 0 || r.height <= 0 {
        return r;
    }
    let x0 = (r.x.div_euclid(tile_size)) * tile_size;
    let y0 = (r.y.div_euclid(tile_size)) * tile_size;
    let x1 = ((r.x + r.width + tile_size - 1).div_euclid(tile_size)) * tile_size;
    let y1 = ((r.y + r.height + tile_size - 1).div_euclid(tile_size)) * tile_size;
    DocRect {
        x: x0,
        y: y0,
        width: x1 - x0,
        height: y1 - y0,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use psyclone_protocol::Ulid;

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn union_grows() {
        let a = DocRect { x: 0, y: 0, width: 10, height: 10 };
        let b = DocRect { x: 5, y: 5, width: 10, height: 10 };
        let u = union_rect(a, b);
        assert_eq!(u, DocRect { x: 0, y: 0, width: 15, height: 15 });
    }

    #[test]
    fn dirty_set_unions_per_layer() {
        let mut d = DirtySet::new();
        let id = lid(1);
        d.mark(id, DocRect { x: 0, y: 0, width: 10, height: 10 });
        d.mark(id, DocRect { x: 20, y: 0, width: 5, height: 5 });
        let r = d.get(id).unwrap();
        assert_eq!(r.width, 25);
    }

    #[test]
    fn snap_to_128() {
        let r = DocRect { x: 10, y: 10, width: 20, height: 20 };
        let s = snap_to_tiles(r, 128);
        assert_eq!(s.x, 0);
        assert_eq!(s.y, 0);
        assert_eq!(s.width, 128);
        assert_eq!(s.height, 128);
    }
}