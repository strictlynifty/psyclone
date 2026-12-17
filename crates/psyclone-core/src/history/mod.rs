//! Command-log history â€” **P1-21**, `03` Â§9, ADR-007.
//!
//! Op-based entries with COW [`TileSnapshot`]s. No full-image snapshots.
//! `TreeDelta` is not used â€” inverse is `Vec<Patch>` (ADR-032 / P1-38).

#![allow(missing_docs)]

pub mod actions;
pub mod brush;
pub mod coalesce;
pub mod journal;
pub mod record;
pub mod snapshot;

pub use actions::{
    DocFingerprint, PlayError, fingerprint, play_action, play_action_with_paint,
    synthetic_30_step_action,
};
pub use brush::{fade_rgba8, history_brush_dab};
pub use coalesce::{default_window_ms, may_coalesce};
pub use journal::{CrashJournal, JournalRecord, journal_for_document};
pub use record::{
    Action, CommandDescriptor, Recordability, RecordedStep, audit_registry, params_complete,
    params_roundtrip_identity, registry_report_markdown, seed_command_registry,
};
pub use snapshot::{HistorySnapshot, SnapshotStore};

use psyclone_protocol::{ContentHash, DocRect, HistoryEntryId, LayerId, Patch, Ulid};

use crate::tiles::TileSnapshot;

/// Who produced the entry (`03` Â§9.2 / R7).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Origin {
    User,
    Script,
    Plugin { name: String },
    Migration { from: String },
    System,
}

/// Coarse entry classification for the History panel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum EntryKind {
    Pixel,
    Structure,
    Property,
    Selection,
    Meta,
}

/// Coalescing key (`03` Â§9.3). `None` closes the entry immediately.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct CoalesceKey(pub String);

/// One history step â€” op-based, not a document snapshot (`03` Â§9.2).
#[derive(Debug, Clone)]
pub struct HistoryEntry {
    pub id: HistoryEntryId,
    pub label: String,
    pub kind: EntryKind,
    pub created_at_ms: u64,
    pub origin: Origin,
    /// Inverse patches applied in order to undo (ADR-032).
    pub inverse: Vec<Patch>,
    /// Nodes touched â€” keyed on `LayerId` ULID, never arena handle (`03` Â§9.6).
    pub touched: Vec<LayerId>,
    /// Pixel content hashes kept alive by `before` snapshots.
    pub blobs: Vec<ContentHash>,
    /// Pixel state before the entry (COW â€” no pixel copy).
    pub before: Vec<TileSnapshot>,
    /// Present only when inverse is not derivable (lossy ops).
    pub after: Option<Vec<TileSnapshot>>,
    pub dirty: Vec<(LayerId, DocRect)>,
    pub coalesce: Option<CoalesceKey>,
    pub retained_bytes: u64,
    pub revision_before: u64,
    pub revision_after: u64,
}

/// Linear undo log with a redo branch (discarded on new push past head).
#[derive(Debug)]
pub struct HistoryLog {
    entries: Vec<HistoryEntry>,
    /// Index of the current head in `entries` (exclusive end of undoable prefix).
    /// `head == entries.len()` means at tip; `head == 0` means fully undone.
    head: usize,
    /// Soft byte budget for uniquely retained snapshot bytes (`03` §9.4).
    budget_bytes: u64,
    /// Running sum of `retained_bytes` for live entries.
    used_bytes: u64,
    /// Max entries (prefs `historyStates`); 0 = unlimited (byte budget only).
    max_entries: usize,
}

impl Default for HistoryLog {
    fn default() -> Self {
        Self {
            entries: Vec::new(),
            head: 0,
            budget_bytes: 512 * 1024 * 1024,
            used_bytes: 0,
            max_entries: 50,
        }
    }
}

impl HistoryLog {
    /// Default budget ≈ 512 MiB of retained unique tile bytes (desktop ballpark).
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    #[must_use]
    pub fn with_budget(budget_bytes: u64) -> Self {
        Self {
            budget_bytes,
            ..Self::default()
        }
    }

    /// Cap entry count (Photoshop-style History States). `0` = no count cap.
    #[must_use]
    pub fn with_max_entries(mut self, max_entries: usize) -> Self {
        self.max_entries = max_entries;
        self
    }

    /// Update max entries and evict oldest if over.
    pub fn set_max_entries(&mut self, max_entries: usize) {
        self.max_entries = max_entries;
        self.evict_over_count();
        self.evict_over_budget();
    }

    #[must_use]
    pub fn max_entries(&self) -> usize {
        self.max_entries
    }

    #[must_use]
    pub fn len(&self) -> usize {
        self.entries.len()
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    #[must_use]
    pub fn can_undo(&self) -> bool {
        self.head > 0
    }

    #[must_use]
    pub fn can_redo(&self) -> bool {
        self.head < self.entries.len()
    }

    #[must_use]
    pub fn head_id(&self) -> Option<HistoryEntryId> {
        if self.head == 0 {
            None
        } else {
            self.entries.get(self.head - 1).map(|e| e.id)
        }
    }

    #[must_use]
    pub fn used_bytes(&self) -> u64 {
        self.used_bytes
    }

    #[must_use]
    pub fn budget_bytes(&self) -> u64 {
        self.budget_bytes
    }

    /// Push a new entry at the head, discarding any redo branch.
    pub fn push(&mut self, entry: HistoryEntry) {
        // Drop redo branch.
        if self.head < self.entries.len() {
            for e in self.entries.drain(self.head..) {
                self.used_bytes = self.used_bytes.saturating_sub(e.retained_bytes);
            }
        }
        self.used_bytes = self.used_bytes.saturating_add(entry.retained_bytes);
        self.entries.push(entry);
        self.head = self.entries.len();
        self.evict_over_count();
        self.evict_over_budget();
    }

    /// Try to coalesce into the head entry when keys match (`03` Â§9.3).
    ///
    /// Keeps the **original** `before` snapshot; extends dirty union and inverse.
    pub fn push_or_coalesce(&mut self, mut entry: HistoryEntry) -> bool {
        if let (Some(key), true) = (entry.coalesce.clone(), self.head > 0)
            && let Some(head) = self.entries.get_mut(self.head - 1)
            && head.coalesce.as_ref() == Some(&key)
        {
            // Keep original before; merge dirty + inverse + after.
            head.inverse.append(&mut entry.inverse);
            head.dirty.append(&mut entry.dirty);
            head.touched.append(&mut entry.touched);
            head.blobs.append(&mut entry.blobs);
            head.label = entry.label;
            head.revision_after = entry.revision_after;
            if entry.after.is_some() {
                head.after = entry.after;
            }
            // retained_bytes: charge only the delta of new unique bytes.
            head.retained_bytes = head.retained_bytes.saturating_add(entry.retained_bytes);
            self.used_bytes = self.used_bytes.saturating_add(entry.retained_bytes);
            self.evict_over_budget();
            return true;
        }
        self.push(entry);
        false
    }

    /// Move head back one; returns the entry to invert.
    pub fn undo(&mut self) -> Option<&HistoryEntry> {
        if self.head == 0 {
            return None;
        }
        self.head -= 1;
        self.entries.get(self.head)
    }

    /// Move head forward one; returns the entry to re-apply.
    pub fn redo(&mut self) -> Option<&HistoryEntry> {
        if self.head >= self.entries.len() {
            return None;
        }
        let e = self.entries.get(self.head);
        self.head += 1;
        e
    }

    #[must_use]
    pub fn entries(&self) -> &[HistoryEntry] {
        &self.entries
    }

    /// True when `id` is present in the log (including redo branch).
    #[must_use]
    pub fn contains_entry(&self, id: HistoryEntryId) -> bool {
        self.entries.iter().any(|e| e.id == id)
    }

    fn evict_over_count(&mut self) {
        if self.max_entries == 0 {
            return;
        }
        // Keep at least the tip entry when head > 0.
        while self.entries.len() > self.max_entries && self.head > 1 {
            let removed = self.entries.remove(0);
            self.used_bytes = self.used_bytes.saturating_sub(removed.retained_bytes);
            self.head -= 1;
        }
        // If fully undone (head == 0) or only tip remains, still cap length by
        // dropping oldest when over max (redo branch already discarded on push).
        while self.entries.len() > self.max_entries && !self.entries.is_empty() {
            let removed = self.entries.remove(0);
            self.used_bytes = self.used_bytes.saturating_sub(removed.retained_bytes);
            if self.head > 0 {
                self.head -= 1;
            }
        }
    }

    fn evict_over_budget(&mut self) {
        // Evict oldest entries while over budget, but never the current head entry alone.
        while self.used_bytes > self.budget_bytes && self.head > 1 {
            let removed = self.entries.remove(0);
            self.used_bytes = self.used_bytes.saturating_sub(removed.retained_bytes);
            self.head -= 1;
        }
    }
}

/// Mint a history entry id from time + randomness.
pub fn mint_entry_id(
    timestamp_ms: u64,
    randomness: u128,
) -> Result<HistoryEntryId, psyclone_protocol::PsyError> {
    Ok(HistoryEntryId(Ulid::from_parts(timestamp_ms, randomness)?))
}

/// Estimate retained bytes from snapshots (unique Arc weight is approximate: sum of tile counts Ã— tile bytes).
#[must_use]
pub fn estimate_snapshot_bytes(snaps: &[TileSnapshot], bytes_per_tile: u64) -> u64 {
    snaps
        .iter()
        .map(|s| s.tiles.len() as u64 * bytes_per_tile)
        .sum()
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

    fn entry(label: &str, retained: u64, coalesce: Option<&str>) -> HistoryEntry {
        HistoryEntry {
            id: mint_entry_id(1, retained as u128 + 1).unwrap(),
            label: label.into(),
            kind: EntryKind::Pixel,
            created_at_ms: 0,
            origin: Origin::User,
            inverse: vec![],
            touched: vec![],
            blobs: vec![],
            before: vec![],
            after: None,
            dirty: vec![],
            coalesce: coalesce.map(|s| CoalesceKey(s.into())),
            retained_bytes: retained,
            revision_before: 0,
            revision_after: 1,
        }
    }

    #[test]
    fn undo_redo_round_trip() {
        let mut log = HistoryLog::new();
        log.push(entry("A", 10, None));
        log.push(entry("B", 10, None));
        assert!(log.can_undo());
        let u = log.undo().unwrap();
        assert_eq!(u.label, "B");
        assert!(log.can_redo());
        let r = log.redo().unwrap();
        assert_eq!(r.label, "B");
    }

    #[test]
    fn redo_branch_discarded_on_push() {
        let mut log = HistoryLog::new();
        log.push(entry("A", 1, None));
        log.push(entry("B", 1, None));
        log.undo();
        log.push(entry("C", 1, None));
        assert_eq!(log.len(), 2);
        assert_eq!(log.entries()[1].label, "C");
    }

    #[test]
    fn coalesce_same_key() {
        let mut log = HistoryLog::new();
        log.push(entry("op", 1, Some("prop:x")));
        let coalesced = log.push_or_coalesce(entry("op2", 2, Some("prop:x")));
        assert!(coalesced);
        assert_eq!(log.len(), 1);
        assert_eq!(log.entries()[0].label, "op2");
    }

    #[test]
    fn budget_evicts_oldest() {
        let mut log = HistoryLog::with_budget(25);
        log.push(entry("A", 10, None));
        log.push(entry("B", 10, None));
        log.push(entry("C", 10, None));
        // over budget → drop A
        assert!(log.len() <= 2);
        assert!(log.used_bytes() <= 25);
    }

    #[test]
    fn max_entries_evicts_oldest() {
        let mut log = HistoryLog::new().with_max_entries(2);
        log.push(entry("A", 1, None));
        log.push(entry("B", 1, None));
        log.push(entry("C", 1, None));
        assert_eq!(log.len(), 2);
        assert_eq!(log.entries()[0].label, "B");
        assert_eq!(log.entries()[1].label, "C");
        log.set_max_entries(1);
        assert_eq!(log.len(), 1);
        assert_eq!(log.entries()[0].label, "C");
    }
}
