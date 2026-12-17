#![allow(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::indexing_slicing
)]
//! P1-39 — DocTree / PixelStore separation (ADR-031, INV-41).
//!
//! The document tree references pixels only via TileStoreId; the derived tree
//! carries no pixel bytes; arena handles are never part of Layer identity.

use psyclone_core::document::{Document, Layer, LayerBody, first_frac};
use psyclone_core::tiles::TileStoreId;
use psyclone_protocol::{LayerId, LayerPosition, Ulid};

#[test]
fn pixel_layer_holds_store_id_not_bytes() {
    let id = LayerId(Ulid::from_parts(1, 1).unwrap());
    let layer = Layer::pixel(
        id,
        LayerPosition::new(None, first_frac().unwrap()),
        "Ink",
        TileStoreId(42),
    );
    match layer.body {
        LayerBody::Pixel { tiles, .. } => assert_eq!(tiles, TileStoreId(42)),
        other => panic!("expected Pixel body, got {other:?}"),
    }
    // Identity is the ULID, not an arena slot.
    assert_eq!(layer.id, id);
}

#[test]
fn document_tree_is_derived_not_authoritative() {
    let mut doc = Document::with_minted_id(1, 99, 32, 32).unwrap();
    let id = LayerId(Ulid::from_parts(1, 7).unwrap());
    doc.insert_layer(Layer::pixel(
        id,
        LayerPosition::new(None, first_frac().unwrap()),
        "A",
        TileStoreId(1),
    ))
    .unwrap();
    assert_eq!(doc.tree.roots.len(), 1);
    doc.tree.roots.clear();
    doc.rebuild_tree();
    assert_eq!(doc.tree.roots.len(), 1);
}

#[test]
fn layer_id_survives_remove_and_is_not_arena_index() {
    let mut doc = Document::with_minted_id(1, 100, 8, 8).unwrap();
    let id = LayerId(Ulid::from_parts(1, 3).unwrap());
    let h = doc
        .insert_layer(Layer::pixel(
            id,
            LayerPosition::new(None, first_frac().unwrap()),
            "X",
            TileStoreId(1),
        ))
        .unwrap();
    // Handle index is a runtime accelerator; identity is ULID.
    assert_ne!(
        h.index as u128,
        id.0.timestamp_ms() as u128 + id.0.randomness()
    );
    doc.layers.remove(id);
    assert!(doc.layers.get(h).is_none());
    assert!(doc.layers.get_by_id(id).is_none());
}
