//! Artboards — **P6-15**.
//!
//! Top-level-only containers with their own bounds, background colour, and
//! ruler origin (`04` §3.4, `01` §1). Layers may auto-nest into the artboard
//! whose bounds contain them; artboards never nest inside artboards
//! (Photopea / R5 §7.6).
//!
//! Pixel paint remains on the host; this module owns geometry + membership
//! rules so PSD export and UI share one source of truth.
//!
//! Membership (`layer_id → artboard_id`) is a **parallel map**, not a layer-tree
//! parent pointer — web paint host may not reparent the arena yet. Export uses
//! the map to nest write-order groups.

#![allow(missing_docs)]

use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use psyclone_protocol::DocRect;

/// Background fill policy for an artboard canvas region.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ArtboardBackground {
    Transparent,
    #[default]
    White,
    Black,
    Custom,
}

/// One artboard. Identity is a stable string (ULID or host-minted).
///
/// An artboard *is* conceptually a top-level group layer in Photoshop; here we
/// keep a parallel list so paint/mirror hosts can adopt without requiring a
/// full group reparent of every existing document.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artboard {
    pub id: String,
    pub name: String,
    pub bounds: DocRect,
    pub background: ArtboardBackground,
    /// Used when `background == Custom` (straight RGBA8).
    pub background_rgba: [u8; 4],
    /// Document-space ruler origin relative to artboard top-left.
    pub ruler_origin: [f32; 2],
    /// Optional preset label (Web 1920×1080, iPhone, …).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preset_name: Option<String>,
    /// When true, layers will not auto-nest into this board (and children of
    /// this board refuse reparent-out only at host policy — core flag for export).
    #[serde(default)]
    pub prevent_auto_nest: bool,
    /// Optional arena group layer id (26-char ULID) when reparent path is active.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group_layer_id: Option<String>,
}

impl Artboard {
    #[must_use]
    pub fn new(id: impl Into<String>, name: impl Into<String>, bounds: DocRect) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            bounds,
            background: ArtboardBackground::White,
            background_rgba: [255, 255, 255, 255],
            ruler_origin: [0.0, 0.0],
            preset_name: None,
            prevent_auto_nest: false,
            group_layer_id: None,
        }
    }

    /// Artboards are top-level only — nesting is rejected.
    #[must_use]
    pub fn can_nest_inside_artboard() -> bool {
        false
    }

    /// Inclusive left/top, exclusive right/bottom (half-open DocRect).
    #[must_use]
    pub fn contains_point(&self, x: i32, y: i32) -> bool {
        let b = &self.bounds;
        if b.width <= 0 || b.height <= 0 {
            return false;
        }
        x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height
    }

    /// Resolved solid background colour for present (alpha 0 = transparent).
    #[must_use]
    pub fn resolved_rgba(&self) -> [u8; 4] {
        match self.background {
            ArtboardBackground::Transparent => [0, 0, 0, 0],
            ArtboardBackground::White => [255, 255, 255, 255],
            ArtboardBackground::Black => [0, 0, 0, 255],
            ArtboardBackground::Custom => self.background_rgba,
        }
    }
}

/// Document-level artboard list.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Artboards {
    pub boards: Vec<Artboard>,
    /// Active / selected artboard id for UI chrome.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub active_id: Option<String>,
    /// Parallel membership: layer id string → artboard id (**P6-15**).
    /// LayerId is a ULID; stored as string for serde/host parity.
    #[serde(default, skip_serializing_if = "HashMap::is_empty")]
    pub membership: HashMap<String, String>,
}

/// Mint a new artboard on the document. Returns the id.
pub fn new_artboard(
    doc: &mut super::Document,
    id: impl Into<String>,
    name: impl Into<String>,
    bounds: DocRect,
) -> String {
    let id = id.into();
    let mut board = Artboard::new(id.clone(), name, bounds);
    // Default name if empty.
    if board.name.trim().is_empty() {
        board.name = format!("Artboard {}", doc.artboards.boards.len() + 1);
    }
    doc.artboards.boards.push(board);
    doc.artboards.active_id = Some(id.clone());
    doc.revision = doc.revision.saturating_add(1);
    id
}

/// Delete by id. Returns false if missing.
pub fn delete_artboard(doc: &mut super::Document, id: &str) -> bool {
    let before = doc.artboards.boards.len();
    doc.artboards.boards.retain(|b| b.id != id);
    if doc.artboards.boards.len() == before {
        return false;
    }
    if doc.artboards.active_id.as_deref() == Some(id) {
        doc.artboards.active_id = doc.artboards.boards.first().map(|b| b.id.clone());
    }
    doc.artboards.membership.retain(|_, bid| bid != id);
    doc.revision = doc.revision.saturating_add(1);
    true
}

/// Assign `layer_id` to `artboard_id`, or clear when `artboard_id` is `None`.
/// Returns false if artboard id is unknown (when Some).
pub fn set_layer_membership(
    doc: &mut super::Document,
    layer_id: &str,
    artboard_id: Option<&str>,
) -> bool {
    match artboard_id {
        None => {
            doc.artboards.membership.remove(layer_id);
            doc.revision = doc.revision.saturating_add(1);
            true
        }
        Some(bid) => {
            if !doc.artboards.boards.iter().any(|b| b.id == bid) {
                return false;
            }
            doc.artboards
                .membership
                .insert(layer_id.to_string(), bid.to_string());
            doc.revision = doc.revision.saturating_add(1);
            true
        }
    }
}

/// Layer ids currently nested under `artboard_id`.
#[must_use]
pub fn members_of(doc: &super::Document, artboard_id: &str) -> Vec<String> {
    doc.artboards
        .membership
        .iter()
        .filter(|(_, bid)| *bid == artboard_id)
        .map(|(lid, _)| lid.clone())
        .collect()
}

/// Auto-nest a layer by document-space centre; records membership.
/// Returns artboard id when nested, `None` when cleared / no target.
pub fn auto_nest_layer(
    doc: &mut super::Document,
    layer_id: &str,
    centre_x: i32,
    centre_y: i32,
) -> Option<String> {
    let target_id = auto_nest_target(doc, centre_x, centre_y).map(|b| b.id.clone());
    match &target_id {
        Some(bid) => {
            doc.artboards
                .membership
                .insert(layer_id.to_string(), bid.clone());
        }
        None => {
            doc.artboards.membership.remove(layer_id);
        }
    }
    doc.revision = doc.revision.saturating_add(1);
    target_id
}

/// Update bounds. Returns false if missing.
pub fn set_artboard_bounds(doc: &mut super::Document, id: &str, bounds: DocRect) -> bool {
    let Some(b) = doc.artboards.boards.iter_mut().find(|b| b.id == id) else {
        return false;
    };
    if bounds.width < 1 || bounds.height < 1 {
        return false;
    }
    b.bounds = bounds;
    doc.revision = doc.revision.saturating_add(1);
    true
}

/// Rename. Returns false if missing.
pub fn rename_artboard(doc: &mut super::Document, id: &str, name: &str) -> bool {
    let Some(b) = doc.artboards.boards.iter_mut().find(|b| b.id == id) else {
        return false;
    };
    b.name = name.to_string();
    doc.revision = doc.revision.saturating_add(1);
    true
}

/// Set background policy (+ optional custom rgba).
pub fn set_artboard_background(
    doc: &mut super::Document,
    id: &str,
    background: ArtboardBackground,
    custom_rgba: Option<[u8; 4]>,
) -> bool {
    let Some(b) = doc.artboards.boards.iter_mut().find(|b| b.id == id) else {
        return false;
    };
    b.background = background;
    if let Some(rgba) = custom_rgba {
        b.background_rgba = rgba;
    }
    doc.revision = doc.revision.saturating_add(1);
    true
}

/// Toggle/set auto-nest prevention on a board.
pub fn set_prevent_auto_nest(doc: &mut super::Document, id: &str, prevent: bool) -> bool {
    let Some(b) = doc.artboards.boards.iter_mut().find(|b| b.id == id) else {
        return false;
    };
    b.prevent_auto_nest = prevent;
    doc.revision = doc.revision.saturating_add(1);
    true
}

/**
 * Auto-nest target: among artboards that contain `(x,y)` and do not have
 * `prevent_auto_nest`, pick the **smallest** area board (most specific), then
 * stable by order. Returns `None` if none match.
 *
 * Callers map this id to a top-level group reparent — core does not invent
 * group layers here (host/paint owns layer tree for web path).
 */
#[must_use]
pub fn auto_nest_target(doc: &super::Document, x: i32, y: i32) -> Option<&Artboard> {
    let mut best: Option<&Artboard> = None;
    let mut best_area = i64::MAX;
    for b in &doc.artboards.boards {
        if b.prevent_auto_nest {
            continue;
        }
        if !b.contains_point(x, y) {
            continue;
        }
        let area = i64::from(b.bounds.width) * i64::from(b.bounds.height);
        if area < best_area {
            best_area = area;
            best = Some(b);
        }
    }
    best
}

/// True when `child_artboard_id` would nest under `parent_artboard_id` — always false.
#[must_use]
pub fn artboard_nest_allowed(_parent: &str, _child: &str) -> bool {
    Artboard::can_nest_inside_artboard()
}

/// Replace boards + membership wholesale (open seed / host sync).
pub fn seed_artboards(
    doc: &mut super::Document,
    boards: Vec<Artboard>,
    membership: HashMap<String, String>,
    active_id: Option<String>,
) {
    doc.artboards.boards = boards;
    doc.artboards.membership = membership;
    doc.artboards.active_id =
        active_id.or_else(|| doc.artboards.boards.first().map(|b| b.id.clone()));
    doc.revision = doc.revision.saturating_add(1);
}

/// Clear all artboards and membership.
pub fn clear_artboards(doc: &mut super::Document) {
    doc.artboards = Artboards::default();
    doc.revision = doc.revision.saturating_add(1);
}

/// Ensure each artboard has a top-level group layer in the arena, then reparent
/// member layers (when membership keys parse as existing LayerIds).
///
/// Returns `(groups_created, layers_reparented)`.
///
/// Adversarial: unknown membership keys / missing layers are skipped (no panic).
/// Artboard-in-artboard is still forbidden (`group` layers stay top-level).
pub fn reparent_members_into_groups(
    doc: &mut super::Document,
) -> Result<(u32, u32), psyclone_protocol::PsyError> {
    use crate::document::{Layer, first_frac};
    use psyclone_protocol::{LayerId, LayerPosition, Ulid};

    let mut groups_created = 0u32;
    // Snapshot board ids to avoid borrow issues while mutating layers.
    let board_ids: Vec<String> = doc.artboards.boards.iter().map(|b| b.id.clone()).collect();
    for bid in &board_ids {
        let needs_group = doc
            .artboards
            .boards
            .iter()
            .find(|b| b.id == *bid)
            .and_then(|b| b.group_layer_id.as_ref())
            .map(|gid| {
                LayerId::parse(gid)
                    .ok()
                    .and_then(|id| doc.layers.get_by_id(id))
                    .is_none()
            })
            .unwrap_or(true);
        if !needs_group {
            continue;
        }
        let name = doc
            .artboards
            .boards
            .iter()
            .find(|b| b.id == *bid)
            .map(|b| b.name.clone())
            .unwrap_or_else(|| bid.clone());
        // Mint group layer id deterministically from board id when possible.
        let group_id = if let Ok(lid) = LayerId::parse(bid) {
            lid
        } else {
            // Hash board string into randomness bits (stable across re-seed).
            let mut r: u128 = 0;
            for (i, byte) in bid.bytes().enumerate().take(16) {
                r |= u128::from(byte) << (8 * (i % 16));
            }
            if r == 0 {
                r = 1;
            }
            LayerId(Ulid::from_parts(2, r).map_err(|e| {
                psyclone_protocol::PsyError::new(
                    psyclone_protocol::PsyErrorCode::Internal,
                    format!("ulid: {e}"),
                )
            })?)
        };
        if doc.layers.get_by_id(group_id).is_none() {
            let frac = first_frac().map_err(|e| {
                psyclone_protocol::PsyError::new(
                    psyclone_protocol::PsyErrorCode::Internal,
                    format!("frac: {e}"),
                )
            })?;
            let group = Layer::group(group_id, LayerPosition::new(None, frac), name);
            doc.insert_layer(group)?;
            groups_created = groups_created.saturating_add(1);
        }
        if let Some(b) = doc.artboards.boards.iter_mut().find(|b| b.id == *bid) {
            b.group_layer_id = Some(group_id.to_string());
        }
    }

    let mut reparented = 0u32;
    let membership: Vec<(String, String)> = doc
        .artboards
        .membership
        .iter()
        .map(|(k, v)| (k.clone(), v.clone()))
        .collect();
    for (layer_s, board_s) in membership {
        let Ok(layer_id) = LayerId::parse(&layer_s) else {
            continue;
        };
        if doc.layers.get_by_id(layer_id).is_none() {
            continue;
        }
        let Some(group_s) = doc
            .artboards
            .boards
            .iter()
            .find(|b| b.id == board_s)
            .and_then(|b| b.group_layer_id.clone())
        else {
            continue;
        };
        let Ok(group_id) = LayerId::parse(&group_s) else {
            continue;
        };
        if doc.layers.get_by_id(group_id).is_none() {
            continue;
        }
        // Do not reparent groups under groups (artboard nest ban).
        if doc.layers.get_by_id(layer_id).is_some_and(Layer::is_group) {
            continue;
        }
        let frac = match doc.layers.get_by_id(layer_id) {
            Some(l) => l.position.frac.clone(),
            None => continue,
        };
        doc.set_position(layer_id, LayerPosition::new(Some(group_id), frac))?;
        reparented = reparented.saturating_add(1);
    }
    Ok((groups_created, reparented))
}

/// Expand document canvas to the union of canvas + all artboard bounds.
pub fn canvas_union_with_artboards(doc: &super::Document) -> DocRect {
    let mut min_x = doc.canvas.x;
    let mut min_y = doc.canvas.y;
    let mut max_x = doc.canvas.x + doc.canvas.width;
    let mut max_y = doc.canvas.y + doc.canvas.height;
    for b in &doc.artboards.boards {
        min_x = min_x.min(b.bounds.x);
        min_y = min_y.min(b.bounds.y);
        max_x = max_x.max(b.bounds.x + b.bounds.width);
        max_y = max_y.max(b.bounds.y + b.bounds.height);
    }
    DocRect {
        x: min_x,
        y: min_y,
        width: (max_x - min_x).max(1),
        height: (max_y - min_y).max(1),
    }
}

/// Common size presets (mockup Options bar).
#[must_use]
pub fn preset_bounds(name: &str) -> Option<DocRect> {
    let (w, h) = match name {
        "Web 1920×1080" | "Web 1920x1080" => (1920, 1080),
        "Web 1280×720" | "Web 1280x720" => (1280, 720),
        "iPhone 14" => (390, 844),
        "iPad" => (820, 1180),
        "Square 1080" => (1080, 1080),
        "A4 @ 72ppi" => (595, 842),
        "Letter @ 72ppi" => (612, 792),
        _ => return None,
    };
    Some(DocRect {
        x: 0,
        y: 0,
        width: w,
        height: h,
    })
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;
    use crate::document::Document;

    fn doc() -> Document {
        Document::with_minted_id(1, 1, 800, 600).unwrap()
    }

    #[test]
    fn no_nest() {
        assert!(!Artboard::can_nest_inside_artboard());
        assert!(!artboard_nest_allowed("a", "b"));
    }

    #[test]
    fn contains_point_half_open() {
        let a = Artboard::new(
            "1",
            "A",
            DocRect {
                x: 10,
                y: 20,
                width: 100,
                height: 50,
            },
        );
        assert!(a.contains_point(10, 20));
        assert!(a.contains_point(109, 69));
        assert!(!a.contains_point(110, 20));
        assert!(!a.contains_point(10, 70));
    }

    #[test]
    fn new_delete_and_active() {
        let mut d = doc();
        let id = new_artboard(
            &mut d,
            "ab1",
            "Main",
            DocRect {
                x: 0,
                y: 0,
                width: 400,
                height: 300,
            },
        );
        assert_eq!(id, "ab1");
        assert_eq!(d.artboards.boards.len(), 1);
        assert_eq!(d.artboards.active_id.as_deref(), Some("ab1"));
        assert!(delete_artboard(&mut d, "ab1"));
        assert!(d.artboards.boards.is_empty());
        assert!(d.artboards.active_id.is_none());
    }

    #[test]
    fn auto_nest_prefers_smaller() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "big",
            "Big",
            DocRect {
                x: 0,
                y: 0,
                width: 400,
                height: 400,
            },
        );
        new_artboard(
            &mut d,
            "small",
            "Small",
            DocRect {
                x: 50,
                y: 50,
                width: 100,
                height: 100,
            },
        );
        let t = auto_nest_target(&d, 60, 60).unwrap();
        assert_eq!(t.id, "small");
        assert!(auto_nest_target(&d, 500, 500).is_none());
    }

    #[test]
    fn prevent_auto_nest_skips() {
        let mut d = doc();
        let id = new_artboard(
            &mut d,
            "p",
            "P",
            DocRect {
                x: 0,
                y: 0,
                width: 200,
                height: 200,
            },
        );
        d.artboards.boards[0].prevent_auto_nest = true;
        assert!(auto_nest_target(&d, 10, 10).is_none());
        let _ = id;
    }

    #[test]
    fn resolved_background() {
        let mut a = Artboard::new(
            "1",
            "A",
            DocRect {
                x: 0,
                y: 0,
                width: 10,
                height: 10,
            },
        );
        assert_eq!(a.resolved_rgba(), [255, 255, 255, 255]);
        a.background = ArtboardBackground::Transparent;
        assert_eq!(a.resolved_rgba()[3], 0);
        a.background = ArtboardBackground::Custom;
        a.background_rgba = [1, 2, 3, 4];
        assert_eq!(a.resolved_rgba(), [1, 2, 3, 4]);
    }

    #[test]
    fn presets() {
        let b = preset_bounds("Web 1920×1080").unwrap();
        assert_eq!(b.width, 1920);
        assert_eq!(b.height, 1080);
        assert!(preset_bounds("nope").is_none());
    }

    #[test]
    fn canvas_union() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "a",
            "A",
            DocRect {
                x: -100,
                y: 0,
                width: 50,
                height: 50,
            },
        );
        let u = canvas_union_with_artboards(&d);
        assert_eq!(u.x, -100);
        assert!(u.width >= 900);
    }

    #[test]
    fn membership_set_and_clear() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "ab1",
            "Main",
            DocRect {
                x: 0,
                y: 0,
                width: 200,
                height: 200,
            },
        );
        assert!(set_layer_membership(&mut d, "L1", Some("ab1")));
        assert!(!set_layer_membership(&mut d, "L1", Some("missing")));
        assert_eq!(members_of(&d, "ab1"), vec!["L1".to_string()]);
        assert!(set_layer_membership(&mut d, "L1", None));
        assert!(members_of(&d, "ab1").is_empty());
    }

    #[test]
    fn auto_nest_layer_records() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "big",
            "Big",
            DocRect {
                x: 0,
                y: 0,
                width: 400,
                height: 400,
            },
        );
        new_artboard(
            &mut d,
            "small",
            "Small",
            DocRect {
                x: 50,
                y: 50,
                width: 100,
                height: 100,
            },
        );
        let id = auto_nest_layer(&mut d, "layer-a", 60, 60);
        assert_eq!(id.as_deref(), Some("small"));
        assert_eq!(
            d.artboards.membership.get("layer-a").map(String::as_str),
            Some("small")
        );
        let gone = auto_nest_layer(&mut d, "layer-a", 500, 500);
        assert!(gone.is_none());
        assert!(!d.artboards.membership.contains_key("layer-a"));
    }

    #[test]
    fn delete_clears_membership() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "ab1",
            "Main",
            DocRect {
                x: 0,
                y: 0,
                width: 100,
                height: 100,
            },
        );
        set_layer_membership(&mut d, "L1", Some("ab1"));
        assert!(delete_artboard(&mut d, "ab1"));
        assert!(d.artboards.membership.is_empty());
    }

    #[test]
    fn seed_and_reparent_members() {
        use crate::document::{Layer, first_frac};
        use crate::tiles::TileStoreId;
        use psyclone_protocol::{LayerId, LayerPosition, Ulid};

        let mut d = doc();
        let lid = LayerId(Ulid::from_parts(1, 99).unwrap());
        d.insert_layer(Layer::pixel(
            lid,
            LayerPosition::new(None, first_frac().unwrap()),
            "Pixel",
            TileStoreId(1),
        ))
        .unwrap();
        new_artboard(
            &mut d,
            "ab1",
            "Main",
            DocRect {
                x: 0,
                y: 0,
                width: 100,
                height: 100,
            },
        );
        set_layer_membership(&mut d, &lid.to_string(), Some("ab1"));
        let (g, r) = reparent_members_into_groups(&mut d).unwrap();
        assert!(g >= 1);
        assert_eq!(r, 1);
        let parent = d.layers.get_by_id(lid).unwrap().position.parent;
        assert!(parent.is_some());
    }

    #[test]
    fn seed_artboards_replaces() {
        let mut d = doc();
        seed_artboards(
            &mut d,
            vec![Artboard::new(
                "x",
                "X",
                DocRect {
                    x: 0,
                    y: 0,
                    width: 10,
                    height: 10,
                },
            )],
            HashMap::from([("L".into(), "x".into())]),
            Some("x".into()),
        );
        assert_eq!(d.artboards.boards.len(), 1);
        assert_eq!(
            d.artboards.membership.get("L").map(String::as_str),
            Some("x")
        );
        clear_artboards(&mut d);
        assert!(d.artboards.boards.is_empty());
    }

    #[test]
    fn prevent_auto_nest_setter() {
        let mut d = doc();
        new_artboard(
            &mut d,
            "ab1",
            "Main",
            DocRect {
                x: 0,
                y: 0,
                width: 100,
                height: 100,
            },
        );
        assert!(set_prevent_auto_nest(&mut d, "ab1", true));
        assert!(d.artboards.boards[0].prevent_auto_nest);
        assert!(!set_prevent_auto_nest(&mut d, "missing", true));
    }
}
