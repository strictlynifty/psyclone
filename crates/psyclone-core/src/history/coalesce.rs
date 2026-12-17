//! History coalescing rules — **P2-40**, `03` §9.3.

#![allow(missing_docs)]

use super::CoalesceKey;

/// Decide whether two consecutive entries may coalesce.
#[must_use]
pub fn may_coalesce(
    a: Option<&CoalesceKey>,
    b: Option<&CoalesceKey>,
    elapsed_ms: u64,
    max_ms: u64,
) -> bool {
    match (a, b) {
        (Some(ka), Some(kb)) if ka == kb => elapsed_ms <= max_ms,
        _ => false,
    }
}

/// Default idle windows from `03` §9.3.
#[must_use]
pub fn default_window_ms(key: &CoalesceKey) -> u64 {
    let s = key.0.as_str();
    if s.starts_with("text:") {
        1200
    } else if s.starts_with("prop:") {
        800
    } else if s.starts_with("move:") || s == "sel" {
        500
    } else {
        0 // structural / brush stroke closed by EndStroke
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_key_within_window() {
        let k = CoalesceKey("prop:L1:opacity".into());
        assert!(may_coalesce(Some(&k), Some(&k), 100, 800));
        assert!(!may_coalesce(Some(&k), Some(&k), 900, 800));
    }

    #[test]
    fn different_keys_never() {
        let a = CoalesceKey("prop:a".into());
        let b = CoalesceKey("prop:b".into());
        assert!(!may_coalesce(Some(&a), Some(&b), 10, 800));
    }
}
