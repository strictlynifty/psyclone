//! Linked smart objects — **P4-24**.

#![allow(missing_docs)]

use serde::{Deserialize, Serialize};

use super::smartobject::{LinkedState, SmartObjectSource};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkedSmartObjectStatus {
    pub path: String,
    pub state: LinkedState,
    pub badge: LinkedBadge,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LinkedBadge {
    Ok,
    Modified,
    Missing,
}

#[must_use]
pub fn badge_for_state(state: LinkedState) -> LinkedBadge {
    match state {
        LinkedState::Ok => LinkedBadge::Ok,
        LinkedState::Modified => LinkedBadge::Modified,
        LinkedState::Missing => LinkedBadge::Missing,
    }
}

#[must_use]
pub fn status_from_source(source: &SmartObjectSource) -> Option<LinkedSmartObjectStatus> {
    match source {
        SmartObjectSource::Linked { path, state, .. } => Some(LinkedSmartObjectStatus {
            path: path.clone(),
            state: *state,
            badge: badge_for_state(*state),
        }),
        SmartObjectSource::Embedded { .. } => None,
    }
}

/// Place Linked: create a linked source entry (missing until host resolves).
#[must_use]
pub fn place_linked(path: impl Into<String>, file_name: impl Into<String>) -> SmartObjectSource {
    SmartObjectSource::Linked {
        path: path.into(),
        file_name: file_name.into(),
        file_type: "8BPB".into(),
        state: LinkedState::Missing,
    }
}

/// Host resolved the file on disk.
#[must_use]
pub fn resolve_linked(source: SmartObjectSource) -> SmartObjectSource {
    match source {
        SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            ..
        } => SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            state: LinkedState::Ok,
        },
        other => other,
    }
}

/// Mark modified when host detects mtime/hash drift.
#[must_use]
pub fn mark_linked_modified(source: SmartObjectSource) -> SmartObjectSource {
    match source {
        SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            ..
        } => SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            state: LinkedState::Modified,
        },
        other => other,
    }
}

/// Mark missing when path no longer exists.
#[must_use]
pub fn mark_linked_missing(source: SmartObjectSource) -> SmartObjectSource {
    match source {
        SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            ..
        } => SmartObjectSource::Linked {
            path,
            file_name,
            file_type,
            state: LinkedState::Missing,
        },
        other => other,
    }
}

/// Relink to a new path (resets to Missing until resolved).
#[must_use]
pub fn relink(
    source: SmartObjectSource,
    new_path: impl Into<String>,
    new_name: impl Into<String>,
) -> SmartObjectSource {
    let file_type = match &source {
        SmartObjectSource::Linked { file_type, .. } => file_type.clone(),
        SmartObjectSource::Embedded { file_type, .. } => file_type.clone(),
    };
    SmartObjectSource::Linked {
        path: new_path.into(),
        file_name: new_name.into(),
        file_type,
        state: LinkedState::Missing,
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;
    use crate::document::smartobject::BlobRef;

    #[test]
    fn place_is_missing_until_resolved() {
        let s = place_linked("/tmp/a.psd", "a.psd");
        let st = status_from_source(&s).unwrap();
        assert_eq!(st.badge, LinkedBadge::Missing);
        let s2 = resolve_linked(s);
        assert_eq!(status_from_source(&s2).unwrap().badge, LinkedBadge::Ok);
    }

    #[test]
    fn modified_badge() {
        let s = mark_linked_modified(place_linked("x", "x.psd"));
        assert_eq!(status_from_source(&s).unwrap().badge, LinkedBadge::Modified);
    }

    #[test]
    fn relink_resets_missing() {
        let s = resolve_linked(place_linked("a", "a.psd"));
        let s2 = relink(s, "b", "b.psd");
        assert_eq!(status_from_source(&s2).unwrap().badge, LinkedBadge::Missing);
        assert_eq!(status_from_source(&s2).unwrap().path, "b");
    }

    #[test]
    fn embedded_has_no_status() {
        let s = SmartObjectSource::Embedded {
            blob: BlobRef {
                hash: "abc".into(),
                byte_len: 0,
            },
            file_name: "e.psd".into(),
            file_type: "8BPB".into(),
            child_document: None,
        };
        assert!(status_from_source(&s).is_none());
    }

    #[test]
    fn missing_badge() {
        let s = mark_linked_missing(resolve_linked(place_linked("p", "p.psd")));
        assert_eq!(status_from_source(&s).unwrap().badge, LinkedBadge::Missing);
    }
}
