//! Derived layer tree + document — **P1-07**, `04` §3.1–§3.2, ADR-030/031.

use hashbrown::HashMap;
use serde::{Deserialize, Serialize};
use psyclone_protocol::{
    DocumentId, LayerHandle, LayerId, LayerPosition, PsyError, PsyErrorCode, PsyResult, Ulid,
};

use super::arena::{Layer, LayerArena, LayerBody};
use super::blend::BlendMode;
use super::comps::LayerComps;
use super::validate::{Violation, validate_document};
use crate::tiles::BitDepth;
use psyclone_protocol::DocRect;

/// Colour mode of the document (`04` §6).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ColorMode {
    #[default]
    Rgb,
    Gray,
    Indexed,
    Cmyk,
    Lab,
}

/// Working colour space tag (v1 subset).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ColorSpace {
    #[default]
    Srgb,
    DisplayP3,
    AdobeRgb,
}

/// Document metadata (title + resolution for Phase 1).
#[derive(Debug, Clone)]
pub struct DocumentMeta {
    pub title: String,
    pub resolution_ppi: f64,
}

impl Default for DocumentMeta {
    fn default() -> Self {
        Self {
            title: String::new(),
            resolution_ppi: 72.0,
        }
    }
}

/// Derived tree index — never serialized (ADR-030).
#[derive(Debug, Clone, Default)]
pub struct LayerTree {
    /// Roots bottom-first in frac order.
    pub roots: Vec<LayerHandle>,
    /// group handle → children in frac order.
    pub children: HashMap<LayerHandle, Vec<LayerHandle>>,
    /// child handle → parent handle.
    pub parent: HashMap<LayerHandle, LayerHandle>,
}

/// The document (`04` §3.2). Pixels live only in [`crate::tiles::TileStore`]s
/// referenced by id (ADR-031).
#[derive(Debug, Clone)]
pub struct Document {
    pub id: DocumentId,
    /// Optimistic concurrency token (`03` §6.3).
    pub revision: u64,
    pub canvas: DocRect,
    pub color_mode: ColorMode,
    pub bit_depth: BitDepth,
    pub color_space: ColorSpace,
    pub layers: LayerArena,
    /// DERIVED. Rebuilt from `Layer.position`.
    pub tree: LayerTree,
    /// Layer comps (04 §3.2 / P6-14). Capture list + last applied.
    pub layer_comps: LayerComps,
    /// Artboards (04 §3.4 / P6-15). Top-level-only bounds containers.
    pub artboards: super::artboard::Artboards,
    pub meta: DocumentMeta,
}

impl Document {
    /// New empty document with a 1×1 canvas (caller resizes).
    ///
    /// # Errors
    ///
    /// Propagates ULID construction errors.
    pub fn new(id: DocumentId, width: i32, height: i32) -> PsyResult<Self> {
        if width < 1 || height < 1 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "canvas dimensions must be ≥ 1 (INV-17)",
            ));
        }
        let mut doc = Self {
            id,
            revision: 0,
            canvas: DocRect {
                x: 0,
                y: 0,
                width,
                height,
            },
            color_mode: ColorMode::Rgb,
            bit_depth: BitDepth::U8,
            color_space: ColorSpace::Srgb,
            layers: LayerArena::new(),
            tree: LayerTree::default(),
            layer_comps: LayerComps::default(),
            artboards: super::artboard::Artboards::default(),
            meta: DocumentMeta::default(),
        };
        doc.rebuild_tree();
        Ok(doc)
    }

    /// Convenience: mint a document id from parts.
    pub fn with_minted_id(
        timestamp_ms: u64,
        randomness: u128,
        width: i32,
        height: i32,
    ) -> PsyResult<Self> {
        let id = DocumentId(Ulid::from_parts(timestamp_ms, randomness)?);
        Self::new(id, width, height)
    }

    /// Insert a layer and rebuild the derived tree. Bumps revision.
    pub fn insert_layer(&mut self, layer: Layer) -> PsyResult<LayerHandle> {
        let h = self.layers.insert(layer)?;
        self.rebuild_tree();
        self.revision = self.revision.saturating_add(1);
        Ok(h)
    }

    /// Set position (reparent/reorder) on one layer. Bumps revision.
    pub fn set_position(&mut self, id: LayerId, position: LayerPosition) -> PsyResult<()> {
        let layer = self.layers.get_by_id_mut(id).ok_or_else(|| {
            PsyError::new(PsyErrorCode::InvalidDocument, "layer not found")
        })?;
        layer.position = position;
        self.rebuild_tree();
        self.revision = self.revision.saturating_add(1);
        Ok(())
    }

    /// Rebuild `tree` from each layer's `position` (ADR-030).
    pub fn rebuild_tree(&mut self) {
        let mut roots: Vec<(psyclone_protocol::FracIndex, LayerHandle, LayerId)> = Vec::new();
        let mut by_parent: HashMap<
            LayerId,
            Vec<(psyclone_protocol::FracIndex, LayerHandle, LayerId)>,
        > = HashMap::new();

        for layer in self.layers.iter() {
            let Some(h) = self.layers.handle_of(layer.id) else {
                continue;
            };
            match layer.position.parent {
                None => roots.push((layer.position.frac.clone(), h, layer.id)),
                Some(p) => {
                    by_parent
                        .entry(p)
                        .or_default()
                        .push((layer.position.frac.clone(), h, layer.id));
                }
            }
        }

        roots.sort_by(|a, b| a.0.cmp(&b.0));
        for list in by_parent.values_mut() {
            list.sort_by(|a, b| a.0.cmp(&b.0));
        }

        let mut tree = LayerTree {
            roots: roots.iter().map(|(_, h, _)| *h).collect(),
            children: HashMap::new(),
            parent: HashMap::new(),
        };

        for (p_id, kids) in &by_parent {
            let Some(p_h) = self.layers.handle_of(*p_id) else {
                continue;
            };
            let child_handles: Vec<LayerHandle> = kids.iter().map(|(_, h, _)| *h).collect();
            for h in &child_handles {
                tree.parent.insert(*h, p_h);
            }
            tree.children.insert(p_h, child_handles);
        }

        // Refresh derived children on group bodies.
        for layer in self.layers.iter() {
            // can't mutably update body while iterating — second pass via handles
            let _ = layer;
        }
        let group_kids: Vec<(LayerHandle, Vec<LayerHandle>)> = tree
            .children
            .iter()
            .map(|(k, v)| (*k, v.clone()))
            .collect();
        for (g_h, kids) in group_kids {
            if let Some(layer) = self.layers.get_mut(g_h)
                && let LayerBody::Group {
                    children,
                    isolated,
                    ..
                } = &mut layer.body
            {
                *children = kids;
                *isolated = layer.blend.blend_mode != BlendMode::PASS;
            }
        }

        self.tree = tree;
    }

    /// Run `04` §10 invariants. Pure; never panics on a bad document.
    #[must_use]
    pub fn validate(&self) -> Vec<Violation> {
        validate_document(self)
    }

    /// Debug assertion helper — returns the first error-severity violation.
    pub fn assert_valid(&self) -> PsyResult<()> {
        for v in self.validate() {
            if v.severity == super::validate::Severity::Error {
                return Err(PsyError::new(
                    PsyErrorCode::InvariantViolation,
                    v.message.clone(),
                )
                .with_context("inv", v.inv.as_str()));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use crate::document::arena::{Layer, first_frac};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::Ulid;

    fn lid(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn insert_rebuilds_roots_in_frac_order() {
        let mut doc = Document::with_minted_id(1, 1, 100, 100).unwrap();
        let f1 = first_frac().unwrap();
        let f2 = psyclone_protocol::FracIndex::between(Some(&f1), None).unwrap();
        doc.insert_layer(Layer::pixel(
            lid(10),
            LayerPosition::new(None, f2.clone()),
            "Top",
            TileStoreId(1),
        ))
        .unwrap();
        doc.insert_layer(Layer::pixel(
            lid(11),
            LayerPosition::new(None, f1),
            "Bottom",
            TileStoreId(2),
        ))
        .unwrap();
        assert_eq!(doc.tree.roots.len(), 2);
        let names: Vec<_> = doc
            .tree
            .roots
            .iter()
            .map(|h| doc.layers.get(*h).unwrap().name.as_str())
            .collect();
        assert_eq!(names, ["Bottom", "Top"]);
        assert!(doc.assert_valid().is_ok());
    }

    #[test]
    fn group_children_derived() {
        let mut doc = Document::with_minted_id(1, 2, 64, 64).unwrap();
        let g = lid(20);
        let c = lid(21);
        let gf = first_frac().unwrap();
        doc.insert_layer(Layer::group(
            g,
            LayerPosition::new(None, gf),
            "Group",
        ))
        .unwrap();
        let cf = first_frac().unwrap();
        doc.insert_layer(Layer::pixel(
            c,
            LayerPosition::new(Some(g), cf),
            "Child",
            TileStoreId(3),
        ))
        .unwrap();
        let g_h = doc.layers.handle_of(g).unwrap();
        assert_eq!(doc.tree.children.get(&g_h).map(|v| v.len()), Some(1));
        assert!(doc.assert_valid().is_ok());
    }
}