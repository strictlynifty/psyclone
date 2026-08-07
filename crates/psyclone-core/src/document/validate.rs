//! Document invariants — **P1-07**, `04` §10.
//!
//! Pure reporting: never mutates, never panics on a malformed document.

use psyclone_protocol::LayerId;

use super::arena::LayerBody;
use super::blend::BlendMode;
use super::tree::Document;

/// Severity of an invariant violation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Severity {
    Error,
    Warning,
}

/// One violation of a named invariant.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Violation {
    /// e.g. `"INV-12"`.
    pub inv: String,
    pub severity: Severity,
    pub message: String,
    pub layer_id: Option<LayerId>,
}

impl Violation {
    fn err(inv: &str, message: impl Into<String>, layer_id: Option<LayerId>) -> Self {
        Self {
            inv: inv.to_owned(),
            severity: Severity::Error,
            message: message.into(),
            layer_id,
        }
    }
}

/// Run the Phase 1 subset of `04` §10 invariants.
#[must_use]
pub fn validate_document(doc: &Document) -> Vec<Violation> {
    let mut out = Vec::new();

    // INV-17 canvas origin and size
    if doc.canvas.x != 0 || doc.canvas.y != 0 || doc.canvas.width < 1 || doc.canvas.height < 1 {
        out.push(Violation::err(
            "INV-17",
            "canvas must be origin 0,0 with width,height ≥ 1",
            None,
        ));
    }

    // INV-38: id keys match layer.id
    for layer in doc.layers.iter() {
        if let Some(h) = doc.layers.handle_of(layer.id)
            && let Some(again) = doc.layers.get(h)
            && again.id != layer.id
        {
            out.push(Violation::err(
                "INV-38",
                "layer id does not match arena key",
                Some(layer.id),
            ));
        }
    }

    // INV-01 / INV-02: every tree handle resolves; every layer appears once
    let mut seen = hashbrown::HashSet::new();
    for h in &doc.tree.roots {
        if doc.layers.get(*h).is_none() {
            out.push(Violation::err(
                "INV-01",
                "root handle does not resolve",
                None,
            ));
        } else if !seen.insert(*h) {
            out.push(Violation::err("INV-02", "duplicate in roots", None));
        }
    }
    for kids in doc.tree.children.values() {
        for h in kids {
            if doc.layers.get(*h).is_none() {
                out.push(Violation::err(
                    "INV-01",
                    "child handle does not resolve",
                    None,
                ));
            } else if !seen.insert(*h) {
                out.push(Violation::err("INV-02", "duplicate in children", None));
            }
        }
    }
    for layer in doc.layers.iter() {
        if let Some(h) = doc.layers.handle_of(layer.id)
            && !seen.contains(&h)
        {
            out.push(Violation::err(
                "INV-02",
                "orphan layer not in tree",
                Some(layer.id),
            ));
        }
    }

    // INV-03: children keys only for groups
    for g_h in doc.tree.children.keys() {
        match doc.layers.get(*g_h) {
            Some(l) if l.is_group() => {}
            Some(l) => out.push(Violation::err(
                "INV-03",
                "tree.children key is not a group",
                Some(l.id),
            )),
            None => out.push(Violation::err(
                "INV-01",
                "tree.children key does not resolve",
                None,
            )),
        }
    }

    // INV-04 / INV-05 / INV-41: parent maps agree with position
    for layer in doc.layers.iter() {
        let Some(h) = doc.layers.handle_of(layer.id) else {
            continue;
        };
        match (layer.position.parent, doc.tree.parent.get(&h)) {
            (None, None) => {
                if !doc.tree.roots.contains(&h) {
                    out.push(Violation::err(
                        "INV-05",
                        "root not listed in tree.roots",
                        Some(layer.id),
                    ));
                }
            }
            (Some(p_id), Some(p_h)) => {
                match doc.layers.get(*p_h) {
                    Some(p) if p.id == p_id => {}
                    _ => out.push(Violation::err(
                        "INV-41",
                        "tree.parent disagrees with position.parent",
                        Some(layer.id),
                    )),
                }
            }
            _ => out.push(Violation::err(
                "INV-41",
                "tree.parent / position.parent mismatch",
                Some(layer.id),
            )),
        }
    }

    // INV-12 / INV-13: pass only on groups; isolated iff not pass
    for layer in doc.layers.iter() {
        let is_pass = layer.blend.blend_mode == BlendMode::PASS;
        if is_pass && !layer.is_group() {
            out.push(Violation::err(
                "INV-12",
                "pass-through blend only legal on groups",
                Some(layer.id),
            ));
        }
        if let LayerBody::Group { isolated, .. } = &layer.body {
            let expect = !is_pass;
            if *isolated != expect {
                out.push(Violation::err(
                    "INV-13",
                    "group.isolated must equal (blendMode !== pass)",
                    Some(layer.id),
                ));
            }
        }
    }

    // INV-39: unique frac among siblings
    let mut sibling_fracs: hashbrown::HashMap<Option<LayerId>, hashbrown::HashSet<String>> =
        hashbrown::HashMap::new();
    for layer in doc.layers.iter() {
        let key = layer.position.parent;
        let frac = layer.position.frac.to_string();
        let set = sibling_fracs.entry(key).or_default();
        if !set.insert(frac) {
            out.push(Violation::err(
                "INV-39",
                "duplicate frac among siblings",
                Some(layer.id),
            ));
        }
    }

    // INV-06: acyclic parent chain (bounded)
    for layer in doc.layers.iter() {
        let mut guard = 0u32;
        let mut cur = layer.position.parent;
        while let Some(p) = cur {
            guard += 1;
            if guard > 256 {
                out.push(Violation::err(
                    "INV-07",
                    "nesting depth exceeds 256",
                    Some(layer.id),
                ));
                break;
            }
            match doc.layers.get_by_id(p) {
                Some(pl) => cur = pl.position.parent,
                None => {
                    out.push(Violation::err(
                        "INV-01",
                        "parent id does not resolve",
                        Some(layer.id),
                    ));
                    break;
                }
            }
            if p == layer.id {
                out.push(Violation::err(
                    "INV-06",
                    "parent cycle detected",
                    Some(layer.id),
                ));
                break;
            }
        }
    }

    out
}