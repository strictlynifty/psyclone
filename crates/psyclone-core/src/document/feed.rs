//! Patch-stream change feed — **P1-38**, `03` §6.4, ADR-032.
//!
//! Builds a [`ChangeNotification`] summary from applied patches. History delta
//! fields expand when the protocol notification gains them (Phase 1 follow-up).

use psyclone_protocol::{ChangeNotification, DocRect, DocumentId, Patch};

/// Coalesced feed builder after a successful batch.
#[derive(Debug, Default)]
pub struct FeedBuilder {
    patches: Vec<Patch>,
    composite_dirty: Vec<DocRect>,
    selection_changed: bool,
}

impl FeedBuilder {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push_patches(&mut self, patches: impl IntoIterator<Item = Patch>) {
        self.patches.extend(patches);
    }

    pub fn mark_composite_dirty(&mut self, rect: DocRect) {
        self.composite_dirty.push(rect);
    }

    pub fn selection_changed(&mut self) {
        self.selection_changed = true;
    }

    /// Emit a change notification matching the protocol envelope shape.
    #[must_use]
    pub fn build(self, document_id: DocumentId, revision: u64) -> ChangeNotification {
        let structure_changed = self.patches.iter().any(|p| {
            matches!(
                p,
                Patch::Insert { .. } | Patch::Delete { .. } | Patch::SetPosition { .. }
            )
        });
        let mut changed_layers = Vec::new();
        for p in &self.patches {
            let id = match p {
                Patch::SetProperty { id, .. }
                | Patch::SetPosition { id, .. }
                | Patch::SetBlobRef { id, .. }
                | Patch::Insert { id, .. }
                | Patch::Delete { id } => *id,
            };
            let s = id.0.to_string();
            if !changed_layers.contains(&s) {
                changed_layers.push(s);
            }
        }
        let invalidated = changed_layers.clone();
        ChangeNotification {
            document_id: document_id.0.to_string(),
            revision,
            cause: None,
            structure_changed,
            changed_layers,
            invalidated_layers: invalidated,
            composite_dirty: self.composite_dirty,
            selection_changed: self.selection_changed,
        }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;
    use psyclone_protocol::{Json, LayerId, PropertyPath, Ulid};

    #[test]
    fn structure_flag_on_delete() {
        let mut f = FeedBuilder::new();
        f.push_patches([Patch::Delete {
            id: LayerId(Ulid::from_parts(1, 1).unwrap()),
        }]);
        let n = f.build(DocumentId(Ulid::from_parts(1, 2).unwrap()), 3);
        assert!(n.structure_changed);
        assert_eq!(n.revision, 3);
    }

    #[test]
    fn property_only_is_not_structure() {
        let mut f = FeedBuilder::new();
        f.push_patches([Patch::SetProperty {
            id: LayerId(Ulid::from_parts(1, 1).unwrap()),
            prop: PropertyPath::parse("name").unwrap(),
            value: Json(serde_json::json!("x")),
        }]);
        let n = f.build(DocumentId(Ulid::from_parts(1, 2).unwrap()), 1);
        assert!(!n.structure_changed);
    }
}
