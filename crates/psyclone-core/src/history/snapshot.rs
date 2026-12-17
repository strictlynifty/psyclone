//! Pinned history snapshots — **P3-26**, `03` section 9.5.
//!
//! Snapshots are *pins* on a history entry id, not full-image document dumps.
//! Restoring replays (or rewinds) the op log to that entry.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use psyclone_protocol::HistoryEntryId;

use super::HistoryLog;

/// User-pinned bookmark on a history entry.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistorySnapshot {
    pub id: String,
    pub entry_id: HistoryEntryId,
    pub label: String,
    pub created_at_ms: u64,
}

/// Registry of pinned snapshots (session + document meta).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct SnapshotStore {
    pub pins: Vec<HistorySnapshot>,
}

impl SnapshotStore {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    /// Pin the current head of the log (if any).
    pub fn pin_head(
        &mut self,
        log: &HistoryLog,
        id: impl Into<String>,
        label: impl Into<String>,
        now_ms: u64,
    ) -> Option<&HistorySnapshot> {
        let entry_id = log.head_id()?;
        let snap = HistorySnapshot {
            id: id.into(),
            entry_id,
            label: label.into(),
            created_at_ms: now_ms,
        };
        // Replace same id if present.
        let id = snap.id.clone();
        if let Some(slot) = self.pins.iter_mut().find(|p| p.id == id) {
            *slot = snap;
        } else {
            self.pins.push(snap);
        }
        self.pins.iter().find(|p| p.id == id)
    }

    pub fn unpin(&mut self, id: &str) -> bool {
        let before = self.pins.len();
        self.pins.retain(|p| p.id != id);
        self.pins.len() != before
    }

    #[must_use]
    pub fn get(&self, id: &str) -> Option<&HistorySnapshot> {
        self.pins.iter().find(|p| p.id == id)
    }

    /// Drop pins whose entry is no longer in the live log.
    pub fn prune_missing(&mut self, log: &HistoryLog) {
        self.pins.retain(|p| log.contains_entry(p.entry_id));
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.pins.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.pins.is_empty()
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::history::{EntryKind, HistoryEntry, HistoryLog, Origin};
    use psyclone_protocol::{HistoryEntryId, Ulid};

    fn entry(n: u128) -> HistoryEntry {
        HistoryEntry {
            id: HistoryEntryId(Ulid::from_parts(1, n).unwrap()),
            label: format!("e{n}"),
            kind: EntryKind::Pixel,
            created_at_ms: n as u64,
            origin: Origin::User,
            inverse: vec![],
            touched: vec![],
            blobs: vec![],
            before: vec![],
            after: None,
            dirty: vec![],
            coalesce: None,
            retained_bytes: 0,
            revision_before: n as u64,
            revision_after: n as u64 + 1,
        }
    }

    #[test]
    fn pin_and_prune() {
        let mut log = HistoryLog::new();
        log.push(entry(1));
        log.push(entry(2));
        let mut store = SnapshotStore::new();
        store.pin_head(&log, "s1", "After paint", 100).unwrap();
        assert_eq!(store.len(), 1);
        // Undo both — pins still reference ids until prune if entries remain in vec
        log.undo();
        log.undo();
        // After full undo, entries still in log under redo branch — contains_entry true
        store.prune_missing(&log);
        assert_eq!(store.len(), 1);
        store.unpin("s1");
        assert!(store.is_empty());
    }

    #[test]
    fn multi_pin_and_repin_same_id_updates_label() {
        let mut log = HistoryLog::new();
        log.push(entry(10));
        log.push(entry(11));
        let mut store = SnapshotStore::new();
        store.pin_head(&log, "a", "First", 1).unwrap();
        log.push(entry(12));
        store.pin_head(&log, "b", "Second", 2).unwrap();
        assert_eq!(store.len(), 2);
        // Re-pin same id updates in place
        store.pin_head(&log, "a", "First-renamed", 3).unwrap();
        assert_eq!(store.len(), 2);
        let a = store.get("a").expect("pin a");
        assert_eq!(a.label, "First-renamed");
        store.unpin("b");
        assert_eq!(store.len(), 1);
    }
}
