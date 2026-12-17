//! `buildElements` + recursive composite structure â€” **P1-15**, `05` Â§4.6â€“Â§4.8.
//!
//! Pass-through groups are **spliced**, not sub-rendered. Clipped runs are
//! grouped here; evaluation of `clbl` is P1-16 (`clip.rs`).

use psyclone_protocol::{LayerHandle, LayerId};

use crate::document::{BlendMode, BlendParams, Document, LayerBody};

/// Extra mask factors distributed from pass-through ancestors (`05` Â§4.5(2)).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ExtraMask {
    /// Multiplier on opacity in `[0,1]`, product of ancestor group opacities.
    pub opacity_mul: f32,
    /// Multiplier on shape in `[0,1]` (mask density chain placeholder).
    pub shape_mul: f32,
}

impl Default for ExtraMask {
    fn default() -> Self {
        Self {
            opacity_mul: 1.0,
            shape_mul: 1.0,
        }
    }
}

impl ExtraMask {
    #[must_use]
    pub fn compose(self, opacity_u8: u8, shape: f32) -> Self {
        Self {
            opacity_mul: self.opacity_mul * (f32::from(opacity_u8) / 255.0),
            shape_mul: self.shape_mul * shape.clamp(0.0, 1.0),
        }
    }
}

/// One composable element after structural rewrite (`05` Â§4.8).
#[derive(Debug, Clone)]
pub enum Element {
    /// A non-group layer (or a group that is not pass-through â€” treated as a unit).
    Leaf {
        handle: LayerHandle,
        id: LayerId,
        /// Effective opacity multiplier after pass-through distribution.
        extra: ExtraMask,
    },
    /// Maximal clipped run: base + consecutive clipping=true siblings (`05` Â§5).
    ClippedRun {
        base: LayerHandle,
        base_id: LayerId,
        clipped: Vec<LayerHandle>,
        clipped_ids: Vec<LayerId>,
        extra: ExtraMask,
    },
    /// Isolated (non-pass) group â€” children rebuilt recursively at composite time.
    IsolatedGroup {
        handle: LayerHandle,
        id: LayerId,
        children: Vec<Element>,
        extra: ExtraMask,
    },
}

/// Build the flat element list for a group's children (or document roots).
///
/// # Invariants
///
/// * Pass-through groups never appear as nodes â€” their children are spliced.
/// * Nested pass-through flattens transitively; opacity multiplies down the chain.
/// * Clipped runs consume the base + all consecutive `clipping=true` above it.
#[must_use]
pub fn build_elements(doc: &Document, parent: Option<LayerHandle>) -> Vec<Element> {
    let kids = children_of(doc, parent);
    build_elements_from_handles(doc, &kids, ExtraMask::default())
}

fn children_of(doc: &Document, parent: Option<LayerHandle>) -> Vec<LayerHandle> {
    match parent {
        None => doc.tree.roots.clone(),
        Some(h) => doc.tree.children.get(&h).cloned().unwrap_or_default(),
    }
}

fn build_elements_from_handles(
    doc: &Document,
    kids: &[LayerHandle],
    extra: ExtraMask,
) -> Vec<Element> {
    let mut out = Vec::new();
    let mut i = 0usize;
    while i < kids.len() {
        let Some(h) = kids.get(i).copied() else {
            break;
        };
        let Some(layer) = doc.layers.get(h) else {
            i += 1;
            continue;
        };

        // Pass-through group: splice children with distributed opacity/mask.
        if let LayerBody::Group { .. } = &layer.body
            && layer.blend.blend_mode == BlendMode::PASS
        {
            let child_handles = children_of(doc, Some(h));
            let child_extra = extra.compose(layer.blend.opacity, 1.0);
            let spliced = build_elements_from_handles(doc, &child_handles, child_extra);
            out.extend(spliced);
            i += 1;
            continue;
        }

        // Clipped run: base (clipping=false) with one or more clipping=true above.
        if !layer.blend.clipping {
            let run = run_above(doc, kids, i);
            if !run.is_empty() {
                let mut clipped_ids = Vec::with_capacity(run.len());
                for &ch in &run {
                    if let Some(cl) = doc.layers.get(ch) {
                        clipped_ids.push(cl.id);
                    }
                }
                out.push(Element::ClippedRun {
                    base: h,
                    base_id: layer.id,
                    clipped: run.clone(),
                    clipped_ids,
                    extra,
                });
                i += 1 + run.len();
                continue;
            }
        }

        // Isolated group: recurse into children as nested element list.
        if let LayerBody::Group { .. } = &layer.body {
            let child_handles = children_of(doc, Some(h));
            let children = build_elements_from_handles(doc, &child_handles, ExtraMask::default());
            out.push(Element::IsolatedGroup {
                handle: h,
                id: layer.id,
                children,
                extra,
            });
            i += 1;
            continue;
        }

        // Leaf (pixel or other non-group).
        out.push(Element::Leaf {
            handle: h,
            id: layer.id,
            extra,
        });
        i += 1;
    }
    out
}

/// Consecutive siblings *above* `i` with `clipping == true` (toward the top of the stack).
///
/// Kids are bottom-to-top, so "above" means higher indices.
fn run_above(doc: &Document, kids: &[LayerHandle], i: usize) -> Vec<LayerHandle> {
    let mut run = Vec::new();
    let mut j = i + 1;
    while j < kids.len() {
        let Some(&kid) = kids.get(j) else {
            break;
        };
        let Some(l) = doc.layers.get(kid) else {
            break;
        };
        if !l.blend.clipping {
            break;
        }
        run.push(kid);
        j += 1;
    }
    run
}

/// Flatten element list to leaf layer ids (for tests / IR stubs).
#[must_use]
pub fn leaf_ids(elements: &[Element]) -> Vec<LayerId> {
    let mut ids = Vec::new();
    collect_ids(elements, &mut ids);
    ids
}

fn collect_ids(elements: &[Element], out: &mut Vec<LayerId>) {
    for e in elements {
        match e {
            Element::Leaf { id, .. } => out.push(*id),
            Element::ClippedRun {
                base_id,
                clipped_ids,
                ..
            } => {
                out.push(*base_id);
                out.extend(clipped_ids.iter().copied());
            }
            Element::IsolatedGroup { id, children, .. } => {
                out.push(*id);
                collect_ids(children, out);
            }
        }
    }
}

/// Effective opacity in `[0,1]` for a leaf after extra distribution.
#[must_use]
pub fn effective_opacity(blend: &BlendParams, extra: ExtraMask) -> f32 {
    (f32::from(blend.opacity) / 255.0) * extra.opacity_mul
}

/// Effective fill in `[0,1]`.
#[must_use]
pub fn effective_fill(blend: &BlendParams) -> f32 {
    f32::from(blend.fill_opacity) / 255.0
}

#[cfg(test)]
#[allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
mod tests {
    use super::*;
    use crate::document::{Document, Layer, LayerBody};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{FracIndex, LayerId, LayerPosition, Ulid};

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    fn mk_doc() -> Document {
        Document::with_minted_id(1, 1, 64, 64).unwrap()
    }

    fn insert_pixel(
        doc: &mut Document,
        id: LayerId,
        parent: Option<LayerId>,
        frac: &str,
        clipping: bool,
    ) {
        let pos = LayerPosition {
            parent,
            frac: FracIndex::parse(frac).unwrap(),
        };
        let mut layer = Layer::pixel(id, pos, "L", TileStoreId(1));
        layer.blend.clipping = clipping;
        doc.layers.insert(layer).unwrap();
        doc.rebuild_tree();
    }

    fn insert_group(
        doc: &mut Document,
        id: LayerId,
        parent: Option<LayerId>,
        frac: &str,
        pass: bool,
    ) {
        let pos = LayerPosition {
            parent,
            frac: FracIndex::parse(frac).unwrap(),
        };
        let mut layer = Layer::group(id, pos, "G");
        if !pass {
            layer.blend.blend_mode = BlendMode::NORMAL;
            if let LayerBody::Group { isolated, .. } = &mut layer.body {
                *isolated = true;
            }
        }
        doc.layers.insert(layer).unwrap();
        doc.rebuild_tree();
    }

    #[test]
    fn pass_through_splices_children_into_parent() {
        let mut doc = mk_doc();
        let g = lid(10);
        let a = lid(11);
        let b = lid(12);
        insert_group(&mut doc, g, None, "a0", true);
        insert_pixel(&mut doc, a, Some(g), "a0", false);
        insert_pixel(&mut doc, b, Some(g), "a1", false);
        let els = build_elements(&doc, None);
        let ids = leaf_ids(&els);
        assert_eq!(ids, vec![a, b]);
        assert!(
            els.iter()
                .all(|e| !matches!(e, Element::IsolatedGroup { .. }))
        );
    }

    #[test]
    fn clipped_run_groups_base_and_clippers() {
        let mut doc = mk_doc();
        let base = lid(20);
        let c1 = lid(21);
        let c2 = lid(22);
        insert_pixel(&mut doc, base, None, "a0", false);
        insert_pixel(&mut doc, c1, None, "a1", true);
        insert_pixel(&mut doc, c2, None, "a2", true);
        let els = build_elements(&doc, None);
        assert_eq!(els.len(), 1);
        match &els[0] {
            Element::ClippedRun {
                base_id,
                clipped_ids,
                ..
            } => {
                assert_eq!(*base_id, base);
                assert_eq!(clipped_ids, &vec![c1, c2]);
            }
            other => panic!("expected ClippedRun, got {other:?}"),
        }
    }

    #[test]
    fn isolated_group_is_a_node() {
        let mut doc = mk_doc();
        let g = lid(30);
        let a = lid(31);
        insert_group(&mut doc, g, None, "a0", false);
        insert_pixel(&mut doc, a, Some(g), "a0", false);
        let els = build_elements(&doc, None);
        assert_eq!(els.len(), 1);
        match &els[0] {
            Element::IsolatedGroup { id, children, .. } => {
                assert_eq!(*id, g);
                assert_eq!(leaf_ids(children), vec![a]);
            }
            other => panic!("expected IsolatedGroup, got {other:?}"),
        }
    }
}
