//! Clipping masks — **P1-16**, `05` §5.
//!
//! Structural rewrite for `clbl` ON/OFF. Pixel evaluation of a clipped run is
//! layered on the CPU path later; this module owns the graph shape and the
//! base-blend-mode rule.

use crate::document::{BlendParams, Document};
use psyclone_protocol::LayerHandle;
use crate::composite::graph::{Element, ExtraMask};

/// How a clipped run meets the page (`05` §5.2).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClblMode {
    /// Isolated sub-group; base mode applies to the whole run (default).
    AsGroup,
    /// Base is ordinary; clipped layers are siblings with extra shape factor.
    AsSiblings,
}

impl ClblMode {
    #[must_use]
    pub fn from_blend(b: &BlendParams) -> Self {
        if b.blend_clipped {
            Self::AsGroup
        } else {
            Self::AsSiblings
        }
    }
}

/// Resolved clipped-run plan for the compositor.
#[derive(Debug, Clone)]
pub struct ClippedRunPlan {
    pub mode: ClblMode,
    pub base: LayerHandle,
    pub clipped: Vec<LayerHandle>,
    /// Extra shape multiplier for each clipped layer (`α_base` at eval time).
    /// Structural placeholder = 1.0 until rasterization supplies α_base.
    pub clip_shape_placeholder: f32,
    pub extra: ExtraMask,
}

/// Plan a clipped run element.
#[must_use]
pub fn plan_clipped_run(doc: &Document, run: &Element) -> Option<ClippedRunPlan> {
    let Element::ClippedRun {
        base,
        clipped,
        extra,
        ..
    } = run
    else {
        return None;
    };
    let layer = doc.layers.get(*base)?;
    Some(ClippedRunPlan {
        mode: ClblMode::from_blend(&layer.blend),
        base: *base,
        clipped: clipped.clone(),
        clip_shape_placeholder: 1.0,
        extra: *extra,
    })
}

/// Rewrite elements so `clbl=OFF` runs become sibling leaves with a clip flag.
///
/// `clbl=ON` runs stay as [`Element::ClippedRun`] for isolated evaluation.
#[must_use]
pub fn expand_clbl_off(doc: &Document, elements: &[Element]) -> Vec<Element> {
    let mut out = Vec::new();
    for e in elements {
        match e {
            Element::ClippedRun {
                base,
                base_id,
                clipped,
                clipped_ids,
                extra,
            } => {
                let Some(base_layer) = doc.layers.get(*base) else {
                    continue;
                };
                if base_layer.blend.blend_clipped {
                    out.push(e.clone());
                } else {
                    // §5.2 OFF: emit base as leaf, then each clipped as leaf
                    // (clip shape applied at alpha-chain time).
                    out.push(Element::Leaf {
                        handle: *base,
                        id: *base_id,
                        extra: *extra,
                    });
                    for (h, id) in clipped.iter().zip(clipped_ids.iter()) {
                        out.push(Element::Leaf {
                            handle: *h,
                            id: *id,
                            extra: *extra,
                        });
                    }
                }
            }
            Element::IsolatedGroup {
                handle,
                id,
                children,
                extra,
            } => {
                out.push(Element::IsolatedGroup {
                    handle: *handle,
                    id: *id,
                    children: expand_clbl_off(doc, children),
                    extra: *extra,
                });
            }
            other => out.push(other.clone()),
        }
    }
    out
}

/// `05` §5.1 rule 3: the **base** blend mode governs how the whole run meets the page.
#[must_use]
pub fn run_page_blend_mode(doc: &Document, base: LayerHandle) -> Option<crate::document::BlendMode> {
    doc.layers.get(base).map(|l| l.blend.blend_mode)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use crate::composite::graph::build_elements;
    use crate::document::{Document, Layer};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{FracIndex, LayerId, LayerPosition, Ulid};

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn clbl_off_expands_to_siblings() {
        let mut doc = Document::with_minted_id(1, 2, 32, 32).unwrap();
        let base = lid(1);
        let c = lid(2);
        for (id, frac, clip, clbl) in [
            (base, "a0", false, false),
            (c, "a1", true, true),
        ] {
            let pos = LayerPosition {
                parent: None,
                frac: FracIndex::parse(frac).unwrap(),
            };
            let mut layer = Layer::pixel(id, pos, "x", TileStoreId(1));
            layer.blend.clipping = clip;
            if id == base {
                layer.blend.blend_clipped = clbl;
            }
            doc.layers.insert(layer).unwrap();
        }
        doc.rebuild_tree();
        let els = build_elements(&doc, None);
        let expanded = expand_clbl_off(&doc, &els);
        assert_eq!(expanded.len(), 2);
        assert!(matches!(expanded[0], Element::Leaf { .. }));
        assert!(matches!(expanded[1], Element::Leaf { .. }));
    }
}