//! `.psy` forward-compatibility — **P2-42**, Spine A7 item 5, `04` §9.5.

#![allow(missing_docs)]

use serde_json::{Map, Value};

/// Run migrations from `from_version` to current. Unknown keys preserved.
pub fn migrate_manifest(mut value: Value, from_version: u32, to_version: u32) -> Value {
    let mut v = from_version;
    while v < to_version {
        value = migrate_one(value, v);
        v += 1;
    }
    value
}

fn migrate_one(value: Value, _from: u32) -> Value {
    // No schema bumps yet — identity, preserving unknown keys.
    value
}

/// Deep-merge preserving unknown keys from `original` in original relative order
/// when serialising objects (serde_json::Map is ordered insertion).
pub fn preserve_unknown(original: &Value, updated: Value) -> Value {
    match (original, updated) {
        (Value::Object(o), Value::Object(u)) => {
            let mut out = Map::new();
            // first keys from original order
            for (k, v) in o {
                if let Some(uv) = u.get(k) {
                    out.insert(k.clone(), preserve_unknown(v, uv.clone()));
                } else {
                    out.insert(k.clone(), v.clone());
                }
            }
            for (k, v) in u {
                if !out.contains_key(&k) {
                    out.insert(k, v);
                }
            }
            Value::Object(out)
        }
        (_, u) => u,
    }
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
    use serde_json::json;

    #[test]
    fn unknown_key_survives() {
        let original = json!({"formatVersion": 1, "plugin.foo": {"a": 1}, "title": "x"});
        let updated = json!({"formatVersion": 1, "title": "y"});
        let m = preserve_unknown(&original, updated);
        assert_eq!(m["plugin.foo"]["a"], 1);
        assert_eq!(m["title"], "y");
        // order: formatVersion, plugin.foo, title
        let keys: Vec<_> = m.as_object().unwrap().keys().cloned().collect();
        assert_eq!(keys[0], "formatVersion");
        assert_eq!(keys[1], "plugin.foo");
    }
}
