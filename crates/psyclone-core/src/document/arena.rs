//! Layer arena â€” **P1-07**, `04` Â§3.5, ADR-029.
//!
//! Identity is [`LayerId`] (ULID). [`LayerHandle`] is a dense runtime accelerator
//! never serialized, never handed across a boundary (INV-41).

use hashbrown::HashMap;
use psyclone_protocol::{
    FracIndex, LayerHandle, LayerId, LayerPosition, PsyError, PsyErrorCode, PsyResult,
};

use super::blend::{BlendMode, BlendParams};
use super::smartobject::SmartObject;
use crate::style::LayerStyle;
use crate::tiles::TileStoreId;
use psyclone_protocol::DocRect;

/// One layer node (`04` Â§3.5).
#[derive(Debug, Clone)]
pub struct Layer {
    /// ULID â€” immutable for the node's life (ADR-029).
    pub id: LayerId,
    /// `(parent, frac)` as one atomic property (ADR-030).
    pub position: LayerPosition,
    pub name: String,
    pub visible: bool,
    pub bounds: DocRect,
    pub tight_bounds: Option<DocRect>,
    pub blend: BlendParams,
    /// Layer styles / effects (04 section 3.8, P3-01).
    pub effects: Option<Box<LayerStyle>>,
    pub body: LayerBody,
}

/// Layer content payload. Pixel and group are Phase 1 essentials.
#[derive(Debug, Clone)]
pub enum LayerBody {
    /// Raster content referenced by store id only (ADR-031).
    Pixel {
        tiles: TileStoreId,
        is_background: bool,
    },
    /// Group. `children` is DERIVED and never serialized (ADR-030).
    Group {
        children: Vec<LayerHandle>,
        open: bool,
        /// Derived: true iff blend mode is not pass-through (INV-13).
        isolated: bool,
    },
    /// Embedded/linked smart object (P3-09).
    SmartObject {
        smart: Box<SmartObject>,
    },
}

impl Layer {
    /// New pixel layer with default blend and empty bounds.
    #[must_use]
    pub fn pixel(
        id: LayerId,
        position: LayerPosition,
        name: impl Into<String>,
        tiles: TileStoreId,
    ) -> Self {
        Self {
            id,
            position,
            name: name.into(),
            visible: true,
            bounds: DocRect::default(),
            tight_bounds: None,
            blend: BlendParams::default(),
            effects: None,
            body: LayerBody::Pixel {
                tiles,
                is_background: false,
            },
        }
    }

    /// New group layer. Defaults to pass-through + non-isolated.
    #[must_use]
    pub fn group(id: LayerId, position: LayerPosition, name: impl Into<String>) -> Self {
        Self {
            id,
            position,
            name: name.into(),
            visible: true,
            bounds: DocRect::default(),
            tight_bounds: None,
            blend: BlendParams {
                blend_mode: BlendMode::PASS,
                ..BlendParams::default()
            },
            effects: None,
            body: LayerBody::Group {
                children: Vec::new(),
                open: true,
                isolated: false,
            },
        }
    }

    /// True when this layer is a group body.
    #[must_use]
    pub const fn is_group(&self) -> bool {
        matches!(self.body, LayerBody::Group { .. })
    }
}

/// Generational arena keyed by ULID (`04` Â§3.5).
#[derive(Debug, Clone, Default)]
pub struct LayerArena {
    slots: Vec<Option<Layer>>,
        generations: Vec<u32>,
        free: Vec<u32>,
    /// Identity â†’ handle. Never persisted.
    index: HashMap<LayerId, LayerHandle>,
}

impl LayerArena {
    /// Empty arena.
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Number of live layers.
    #[must_use]
    pub fn len(&self) -> usize {
        self.index.len()
    }

    /// Whether no layers are live.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.index.is_empty()
    }

    /// Resolve a ULID to a handle, if present.
    #[must_use]
    pub fn handle_of(&self, id: LayerId) -> Option<LayerHandle> {
        self.index.get(&id).copied()
    }

    /// Resolve a handle to a layer, checking generation.
    #[must_use]
    pub fn get(&self, h: LayerHandle) -> Option<&Layer> {
        let idx = h.index as usize;
        let slot_gen = self.generations.get(idx).copied()?;
        if slot_gen != h.generation {
            return None;
        }
        self.slots.get(idx).and_then(|s| s.as_ref())
    }

    /// Mutable resolve.
    pub fn get_mut(&mut self, h: LayerHandle) -> Option<&mut Layer> {
        let idx = h.index as usize;
        let slot_gen = self.generations.get(idx).copied()?;
        if slot_gen != h.generation {
            return None;
        }
        self.slots.get_mut(idx).and_then(|s| s.as_mut())
    }

    /// Lookup by ULID.
    #[must_use]
    pub fn get_by_id(&self, id: LayerId) -> Option<&Layer> {
        self.handle_of(id).and_then(|h| self.get(h))
    }

    /// Mutable lookup by ULID.
    pub fn get_by_id_mut(&mut self, id: LayerId) -> Option<&mut Layer> {
        let h = self.handle_of(id)?;
        self.get_mut(h)
    }

    /// Insert a layer. Fails if the id is already present (INV-38).
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] on duplicate id.
    pub fn insert(&mut self, layer: Layer) -> PsyResult<LayerHandle> {
        if self.index.contains_key(&layer.id) {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "duplicate LayerId (INV-38)",
            )
            .with_context("inv", "INV-38"));
        }
        let id = layer.id;
        let handle = if let Some(idx) = self.free.pop() {
            let i = idx as usize;
            if let Some(slot) = self.slots.get_mut(i) {
                *slot = Some(layer);
            }
            let slot_gen = self.generations.get(i).copied().unwrap_or(0);
            LayerHandle {
                index: idx,
                generation: slot_gen,
            }
        } else {
            let idx = self.slots.len() as u32;
            self.slots.push(Some(layer));
            self.generations.push(0);
            LayerHandle {
                index: idx,
                generation: 0,
            }
        };
        self.index.insert(id, handle);
        Ok(handle)
    }

    /// Remove by ULID. Bumps generation so stale handles fail.
    pub fn remove(&mut self, id: LayerId) -> Option<Layer> {
        let handle = self.index.remove(&id)?;
        let i = handle.index as usize;
        let layer = self.slots.get_mut(i).and_then(Option::take)?;
        if let Some(slot_gen) = self.generations.get_mut(i) {
            *slot_gen = slot_gen.saturating_add(1);
        }
        self.free.push(handle.index);
        Some(layer)
    }

    /// Iterate live layers.
    pub fn iter(&self) -> impl Iterator<Item = &Layer> {
        self.slots.iter().filter_map(|s| s.as_ref())
    }

    /// All live handles.
    pub fn handles(&self) -> impl Iterator<Item = LayerHandle> + '_ {
        self.index.values().copied()
    }
}

/// Convenience: first free sibling key under a parent.
pub fn first_frac() -> PsyResult<FracIndex> {
    FracIndex::between(None, None)
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use psyclone_protocol::Ulid;

    fn id(n: u128) -> LayerId {
        LayerId(Ulid::from_parts(1, n).unwrap())
    }

    #[test]
    fn insert_and_lookup() {
        let mut a = LayerArena::new();
        let lid = id(1);
        let pos = LayerPosition::new(None, first_frac().unwrap());
        let h = a
            .insert(Layer::pixel(lid, pos, "Background", TileStoreId(1)))
            .unwrap();
        assert_eq!(a.get(h).unwrap().name, "Background");
        assert_eq!(a.handle_of(lid), Some(h));
    }

    #[test]
    fn stale_handle_after_remove() {
        let mut a = LayerArena::new();
        let lid = id(2);
        let pos = LayerPosition::new(None, first_frac().unwrap());
        let h = a
            .insert(Layer::pixel(lid, pos, "X", TileStoreId(0)))
            .unwrap();
        a.remove(lid);
        assert!(a.get(h).is_none());
    }

    #[test]
    fn duplicate_id_is_error() {
        let mut a = LayerArena::new();
        let lid = id(3);
        let pos = LayerPosition::new(None, first_frac().unwrap());
        a.insert(Layer::pixel(lid, pos.clone(), "A", TileStoreId(0)))
            .unwrap();
        let err = a
            .insert(Layer::pixel(lid, pos, "B", TileStoreId(1)))
            .unwrap_err();
        assert_eq!(err.code, PsyErrorCode::InvariantViolation);
    }
}
