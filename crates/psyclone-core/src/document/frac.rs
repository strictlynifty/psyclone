//! Fractional-index integration — **P1-36**, ADR-030, `04` §3.1 INV-39/40/41.
//!
//! Keygen lives in `psyclone-protocol::order`. This module wires:
//! * jittered keygen against a deterministic stream (`entropy: u64` recorded in the command)
//! * rebalance of one parent's children as a set of `SetPosition` patches
//! * helpers used by `apply` / validators

use psyclone_protocol::{
    FracIndex, LayerId, LayerPosition, Patch, PsyError, PsyErrorCode, PsyResult, rebalance,
};

use super::Document;

/// Mint a sibling key between `before` and `after` with recorded entropy.
///
/// # Errors
///
/// Propagates [`FracIndex::between_jittered`] failures (unordered bounds).
pub fn allocate_frac(
    before: Option<&FracIndex>,
    after: Option<&FracIndex>,
    entropy: u64,
) -> PsyResult<FracIndex> {
    FracIndex::between_jittered(before, after, entropy)
}

/// Rebalance all children of `parent` (or roots when `None`) to evenly spaced keys.
///
/// Returns patches only — does not mutate the document (callers apply via the patch path).
/// Order of patches matches current frac order.
///
/// # Errors
///
/// Propagates rebalance arithmetic failures.
pub fn rebalance_parent(doc: &Document, parent: Option<LayerId>) -> PsyResult<Vec<Patch>> {
    let mut siblings: Vec<(LayerId, FracIndex)> = doc
        .layers
        .iter()
        .filter(|l| l.position.parent == parent)
        .map(|l| (l.id, l.position.frac.clone()))
        .collect();
    siblings.sort_by(|a, b| a.1.cmp(&b.1));
    if siblings.len() < 2 {
        return Ok(Vec::new());
    }
    let ids: Vec<LayerId> = siblings.iter().map(|(id, _)| *id).collect();
    let old_keys: Vec<FracIndex> = siblings.iter().map(|(_, f)| f.clone()).collect();
    let new_keys = rebalance(&old_keys)?;
    let mut patches = Vec::with_capacity(ids.len());
    for (id, frac) in ids.into_iter().zip(new_keys) {
        patches.push(Patch::SetPosition {
            id,
            position: LayerPosition::new(parent, frac),
        });
    }
    Ok(patches)
}

/// True when any sibling key under `parent` exceeds `max_len` digits (rebalance trigger).
#[must_use]
pub fn needs_rebalance(doc: &Document, parent: Option<LayerId>, max_len: usize) -> bool {
    doc.layers
        .iter()
        .filter(|l| l.position.parent == parent)
        .any(|l| l.position.frac.len() > max_len)
}

/// Validate INV-39: unique fracs among siblings.
pub fn check_unique_fracs(doc: &Document) -> PsyResult<()> {
    use hashbrown::{HashMap, HashSet};
    let mut map: HashMap<Option<LayerId>, HashSet<String>> = HashMap::new();
    for layer in doc.layers.iter() {
        let key = layer.position.parent;
        let frac = layer.position.frac.as_str().to_owned();
        let set = map.entry(key).or_default();
        if !set.insert(frac) {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "INV-39: duplicate frac among siblings",
            ));
        }
    }
    Ok(())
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
    use crate::document::Document;
    use crate::document::arena::{Layer, first_frac};
    use crate::tiles::TileStoreId;
    use psyclone_protocol::{LayerId, LayerPosition, Ulid};

    #[test]
    fn allocate_is_between_bounds() {
        let a = FracIndex::between(None, None).unwrap();
        let b = FracIndex::between(Some(&a), None).unwrap();
        let mid = allocate_frac(Some(&a), Some(&b), 0xDEAD_BEEF).unwrap();
        assert!(a < mid && mid < b);
    }

    #[test]
    fn rebalance_emits_set_position_patches() {
        let mut doc = Document::with_minted_id(1, 9, 16, 16).unwrap();
        let f1 = first_frac().unwrap();
        let f2 = FracIndex::between(Some(&f1), None).unwrap();
        for (n, f) in [(1u128, f1), (2, f2)] {
            let id = LayerId(Ulid::from_parts(1, n).unwrap());
            let layer = Layer::pixel(id, LayerPosition::new(None, f), "L", TileStoreId(1));
            doc.layers.insert(layer).unwrap();
        }
        doc.rebuild_tree();
        let patches = rebalance_parent(&doc, None).unwrap();
        assert_eq!(patches.len(), 2);
        assert!(matches!(patches[0], Patch::SetPosition { .. }));
    }
}
