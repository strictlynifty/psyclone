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
        SmartObjectSource::Linked {
            path,
            state,
            ..
        } => Some(LinkedSmartObjectStatus {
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

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used)]
mod tests {
    use super::*;

    #[test]
    fn place_is_missing_until_resolved() {
        let s = place_linked("/tmp/a.psd", "a.psd");
        let st = status_from_source(&s).unwrap();
        assert_eq!(st.badge, LinkedBadge::Missing);
    }
}