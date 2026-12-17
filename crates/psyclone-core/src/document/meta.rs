//! Namespaced metadata bag — **P2-41**, Spine A7 item 6, `04` §1.2.
//!
//! `psyclone.*` reserved; everything else open to plugins.

#![allow(missing_docs)]

use std::collections::BTreeMap;

use psyclone_protocol::Json;

pub type Namespace = String;

/// Per-node metadata map.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct MetaBag {
    pub entries: BTreeMap<Namespace, Json>,
}

impl MetaBag {
    #[must_use]
    pub fn new() -> Self {
        Self::default()
    }

    pub fn set(&mut self, ns: impl Into<String>, value: Json) {
        self.entries.insert(ns.into(), value);
    }

    #[must_use]
    pub fn get(&self, ns: &str) -> Option<&Json> {
        self.entries.get(ns)
    }

    /// True if namespace is reserved for the product.
    #[must_use]
    pub fn is_reserved(ns: &str) -> bool {
        ns == "psyclone" || ns.starts_with("psyclone.")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reserved() {
        assert!(MetaBag::is_reserved("psyclone.ui"));
        assert!(!MetaBag::is_reserved("plugin.foo"));
    }
}
