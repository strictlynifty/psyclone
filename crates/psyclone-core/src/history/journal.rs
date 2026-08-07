//! Journal-backed crash recovery — **P3-26**, `03` section 9.6.
//!
//! Append-only record of committed commands. On crash, replay from last checkpoint.
//! Host persists bytes (OPFS / Node FS); this module owns the format.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use psyclone_protocol::{DocumentId, HistoryEntryId, Json};

/// One journal record.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum JournalRecord {
    /// Start of a session / document open.
    Open {
        document_id: String,
        revision: u64,
        wall_ms: u64,
    },
    /// A committed command (JSON-encoded command payload).
    Commit {
        entry_id: String,
        revision_after: u64,
        label: String,
        /// Opaque command JSON (host-serialized).
        command: Json,
        wall_ms: u64,
    },
    /// Checkpoint: host may drop prior records for compaction.
    Checkpoint {
        revision: u64,
        entry_id: Option<String>,
        wall_ms: u64,
    },
    /// Explicit close / clean shutdown.
    Close {
        revision: u64,
        wall_ms: u64,
    },
}

/// In-memory journal (host flushes `records` / `bytes()` to disk).
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct CrashJournal {
    pub document_id: String,
    pub records: Vec<JournalRecord>,
    /// Last checkpoint index in `records` (inclusive), if any.
    pub last_checkpoint: Option<usize>,
}

impl CrashJournal {
    #[must_use]
    pub fn new(document_id: impl Into<String>) -> Self {
        Self {
            document_id: document_id.into(),
            records: Vec::new(),
            last_checkpoint: None,
        }
    }

    pub fn open(&mut self, revision: u64, wall_ms: u64) {
        let id = self.document_id.clone();
        self.records.push(JournalRecord::Open {
            document_id: id,
            revision,
            wall_ms,
        });
    }

    pub fn commit(
        &mut self,
        entry_id: HistoryEntryId,
        revision_after: u64,
        label: impl Into<String>,
        command: Json,
        wall_ms: u64,
    ) {
        self.records.push(JournalRecord::Commit {
            entry_id: entry_id.0.to_string(),
            revision_after,
            label: label.into(),
            command,
            wall_ms,
        });
    }

    pub fn checkpoint(&mut self, revision: u64, entry_id: Option<HistoryEntryId>, wall_ms: u64) {
        self.records.push(JournalRecord::Checkpoint {
            revision,
            entry_id: entry_id.map(|e| e.0.to_string()),
            wall_ms,
        });
        self.last_checkpoint = Some(self.records.len() - 1);
    }

    pub fn close(&mut self, revision: u64, wall_ms: u64) {
        self.records.push(JournalRecord::Close { revision, wall_ms });
    }

    /// Records to replay after the last checkpoint (or all commits after Open).
    #[must_use]
    pub fn replay_from_checkpoint(&self) -> &[JournalRecord] {
        match self.last_checkpoint {
            Some(i) if i + 1 < self.records.len() => self.records.get(i + 1..).unwrap_or(&[]),
            Some(_) => &[],
            None => &self.records,
        }
    }

    /// Compact: drop records before last checkpoint (keep checkpoint itself).
    pub fn compact(&mut self) {
        if let Some(i) = self.last_checkpoint {
            self.records.drain(0..i);
            self.last_checkpoint = Some(0);
        }
    }

    /// Serialize for host persistence.
    pub fn to_json(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string(self)
    }

    pub fn from_json(s: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(s)
    }

    /// True when the journal ends with Close (clean exit).
    #[must_use]
    pub fn is_clean(&self) -> bool {
        matches!(self.records.last(), Some(JournalRecord::Close { .. }))
    }

    #[must_use]
    pub fn needs_recovery(&self) -> bool {
        !self.records.is_empty() && !self.is_clean()
    }
}

/// Helper: bind a DocumentId into journal open.
#[must_use]
pub fn journal_for_document(doc_id: DocumentId) -> CrashJournal {
    CrashJournal::new(doc_id.0.to_string())
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::indexing_slicing)]
mod tests {
    use super::*;
    use psyclone_protocol::{HistoryEntryId, Ulid};

    #[test]
    fn replay_after_checkpoint() {
        let mut j = CrashJournal::new("doc");
        j.open(0, 1);
        j.commit(
            HistoryEntryId(Ulid::from_parts(1, 1).unwrap()),
            1,
            "a",
            Json(serde_json::json!({})),
            2,
        );
        j.checkpoint(1, Some(HistoryEntryId(Ulid::from_parts(1, 1).unwrap())), 3);
        j.commit(
            HistoryEntryId(Ulid::from_parts(1, 2).unwrap()),
            2,
            "b",
            Json(serde_json::json!({"op": 1})),
            4,
        );
        let replay = j.replay_from_checkpoint();
        assert_eq!(replay.len(), 1);
        assert!(matches!(&replay[0], JournalRecord::Commit { label, .. } if label == "b"));
    }

    #[test]
    fn dirty_needs_recovery() {
        let mut j = CrashJournal::new("doc");
        j.open(0, 1);
        assert!(j.needs_recovery());
        j.close(0, 2);
        assert!(!j.needs_recovery());
    }

    #[test]
    fn roundtrip_json() {
        let mut j = CrashJournal::new("doc");
        j.open(0, 1);
        let s = j.to_json().unwrap();
        let back = CrashJournal::from_json(&s).unwrap();
        assert_eq!(j, back);
    }

    /// P5-12: force-kill leaves journal dirty → recovery required.
    #[test]
    fn force_kill_needs_recovery() {
        let mut j = CrashJournal::new("doc");
        j.open(0, 1);
        j.commit(
            HistoryEntryId(Ulid::from_parts(1, 9).unwrap()),
            1,
            "paint",
            Json(serde_json::json!({"op": "stroke"})),
            2,
        );
        // No close — content process killed.
        assert!(j.needs_recovery());
        let replay = j.replay_from_checkpoint();
        assert!(!replay.is_empty());
    }
}