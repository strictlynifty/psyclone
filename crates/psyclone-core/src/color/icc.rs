//! Embedded ICC — **P2-34**, `07` §10.
//!
//! Stores raw profile bytes; full lcms2 transform is ADR-020 provisional.

#![allow(missing_docs)]

/// Embedded ICC profile blob (PSD resource 1039).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct IccProfile {
    pub bytes: Vec<u8>,
}

impl IccProfile {
    #[must_use]
    pub fn from_bytes(bytes: Vec<u8>) -> Self {
        Self { bytes }
    }

    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.bytes.is_empty()
    }

    /// PSD image resource 1041: document is intentionally untagged.
    #[must_use]
    pub fn untagged_marker() -> bool {
        true
    }
}

/// Document colour management state (minimal).
#[derive(Debug, Clone, Default)]
pub struct ColorManagement {
    pub profile: Option<IccProfile>,
    pub untagged: bool,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stores_bytes() {
        let p = IccProfile::from_bytes(vec![1, 2, 3]);
        assert_eq!(p.bytes.len(), 3);
    }
}
