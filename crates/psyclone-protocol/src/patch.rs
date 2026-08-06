//! Layer B — the minimal write vocabulary every command lowers to.
//!
//! Spec: [`03-Architecture-Overview.md` §6.4] and **ADR-032**, which is the reasoning.
//!
//! # Two op layers, and why this one is small
//!
//! **Layer A** is the rich, intent-shaped [`crate::Command`] union: `MergeDown`,
//! `ApplyGaussianBlur`, `FlattenGroup`. It is what the undo stack, the scripting API, the
//! macro recorder and the plugin API speak, it is **not** commutative, and no effort will
//! be spent making it so. **Layer B is this module**: five members and nothing else.
//! ADR-032's architectural requirement is that every Layer-A command deterministically
//! *lowers* to a Layer-B write set — `apply(doc, cmd) -> Vec<Patch>` — and that this is
//! the single write path into the document.
//!
//! The payoff is stated for the raster editor today, not for anything collaborative: one
//! mechanism feeds four consumers that would each otherwise need their own. The UI mirror
//! patches one field instead of re-deriving a view model (`03` §7.2); render invalidation
//! distinguishes `blend.opacity` (recomposite) from `name` (repaint one panel row);
//! autosave writes a delta instead of a revision; and the plugin change API has something
//! to hand out that is not the whole document.
//!
//! # This enum is deliberately closed
//!
//! [`Patch`] carries no `#[non_exhaustive]` and no catch-all variant. ADR-032's "revisit
//! if" clause names the failure mode precisely: *"the exhaustiveness test becomes a rubber
//! stamp because a `Patch::Opaque` escape hatch gets added — that is the failure mode to
//! watch for, and it should be caught in review."* A patch vocabulary that can express
//! anything expresses nothing, and the whole design rests on it staying at five.
//!
//! # What is *not* here
//!
//! `apply` itself. Lowering is **P1-37**, and it needs a document model to lower against.
//! Phase 0 owns the vocabulary (`09` §4 P0-30); Phase 1 owns the machine that speaks it.

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::{PsyError, PsyErrorCode, PsyResult};
use crate::id::LayerId;
use crate::order::LayerPosition;
use crate::ts_brand::ts_brand;

/// An arbitrary JSON value — `03` §6.4's `Json`.
///
/// The property boundary is the unit of change (ADR-032), and a property's value is
/// whatever that property is: a number for `blend.opacity`, a string for `name`, an object
/// for a gradient stop list. Typing it as JSON at the boundary is what keeps the patch
/// vocabulary at five members instead of one per property type.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Json(pub serde_json::Value);

impl Json {
    /// The wrapped value.
    #[must_use]
    pub const fn value(&self) -> &serde_json::Value {
        &self.0
    }
}

impl From<serde_json::Value> for Json {
    fn from(v: serde_json::Value) -> Self {
        Self(v)
    }
}

impl ts_rs::TS for Json {
    type WithoutGenerics = Self;
    const DOCS: Option<&'static str> = Some(
        "/**\n * An arbitrary JSON value — the value half of a `SetProperty` patch.\n * `03` §6.4; ADR-032.\n */\n",
    );

    fn ident() -> String {
        "Json".to_owned()
    }
    fn name() -> String {
        "Json".to_owned()
    }
    fn decl() -> String {
        "type Json = null | boolean | number | string | Json[] | { [key: string]: Json };"
            .to_owned()
    }
    fn decl_concrete() -> String {
        <Self as ts_rs::TS>::decl()
    }
    fn inline() -> String {
        "Json".to_owned()
    }
    /// See [`crate::ts_brand`]: returning the inline form rather than panicking turns a
    /// codegen mistake into a `tsc` error in CI's stage 0.
    fn inline_flattened() -> String {
        <Self as ts_rs::TS>::inline()
    }
    fn output_path() -> Option<&'static std::path::Path> {
        Some(std::path::Path::new("generated/Json.ts"))
    }
}

/// A dotted path into a layer's properties — `blend.opacity`, `mask.density`, `name`.
///
/// This is the granularity at which change is reported, inverted, autosaved and handed to
/// plugins (`03` §6.4). The path's *vocabulary* is the document model's business (P1-07);
/// what is fixed here is the shape: non-empty, dot-separated, no empty segment.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(into = "String", try_from = "String")]
pub struct PropertyPath(Box<str>);

impl PropertyPath {
    /// Validate and wrap a dotted property path.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] when the path is empty or has an empty
    /// segment (`""`, `"a."`, `".a"`, `"a..b"`) — each of which would make two different
    /// paths compare equal after a naive split, and a patch stream is only useful if a
    /// path names exactly one property.
    pub fn parse(s: &str) -> PsyResult<Self> {
        if s.is_empty() || s.split('.').any(str::is_empty) {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "a property path is non-empty and has no empty segment",
            )
            .with_context("value", s));
        }
        Ok(Self(s.into()))
    }

    /// The dotted text.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl From<PropertyPath> for String {
    fn from(v: PropertyPath) -> Self {
        v.0.into_string()
    }
}

impl TryFrom<String> for PropertyPath {
    type Error = PsyError;
    fn try_from(v: String) -> Result<Self, Self::Error> {
        Self::parse(&v)
    }
}

impl std::str::FromStr for PropertyPath {
    type Err = PsyError;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}

ts_brand!(
    PropertyPath,
    "PropertyPath",
    "generated/PropertyPath.ts",
    "/**\n * Dotted path into a layer's properties, e.g. `blend.opacity`, `mask.density`.\n * `03` §6.4.\n */\n"
);

/// A content hash naming pixel content in the `PixelStore` (ADR-031).
///
/// `04` §9.4: BLAKE3-256 truncated to 128 bits over the compressed record bytes, written
/// as 32 lowercase hex characters. Hashing is what makes `SetBlobRef` expressible and what
/// lets an undo entry reference pixels by *what they are* rather than by "the previous
/// state of the layer at position 3".
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(into = "String", try_from = "String")]
pub struct ContentHash(Box<str>);

/// `04` §9.4: `blobName = hex(BLAKE3-256(recordBytes))[0..32]`.
const CONTENT_HASH_LEN: usize = 32;

impl ContentHash {
    /// Validate and wrap a content hash.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] when the text is not exactly 32 lowercase hex
    /// characters. Strict because the hash is also a *path* in the `.psy` container
    /// (`tiles/<xx>/<hash>.tile`, `04` §9.4), and a container path built from unvalidated
    /// text is a traversal bug waiting for a hostile file.
    pub fn parse(s: &str) -> PsyResult<Self> {
        let ok = s.len() == CONTENT_HASH_LEN
            && s.bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b));
        if !ok {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "a content hash is 32 lowercase hex characters (04 §9.4)",
            )
            .with_context("value", s));
        }
        Ok(Self(s.into()))
    }

    /// The hex text.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl From<ContentHash> for String {
    fn from(v: ContentHash) -> Self {
        v.0.into_string()
    }
}

impl TryFrom<String> for ContentHash {
    type Error = PsyError;
    fn try_from(v: String) -> Result<Self, Self::Error> {
        Self::parse(&v)
    }
}

impl std::str::FromStr for ContentHash {
    type Err = PsyError;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}

ts_brand!(
    ContentHash,
    "ContentHash",
    "generated/ContentHash.ts",
    "/**\n * `04` §9.4 — BLAKE3-256 truncated to 128 bits over the compressed record\n * bytes, as 32 lowercase hex characters. Names pixel content in the PixelStore\n * (ADR-031).\n */\n"
);

/// Which pixel-content reference on a node a [`Patch::SetBlobRef`] names (`03` §6.4).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export_to = "generated/", rename_all = "camelCase")]
pub enum BlobSlot {
    /// The layer's own pixels (`04` §3.3 `PixelLayer.tiles`).
    Tiles,
    /// The layer mask's pixels (`04` §3.4 `LayerMask.tiles`).
    Mask,
    /// The real (vector-rasterised) mask's pixels (`04` §3.4 `RealMask.tiles`).
    RealMask,
}

/// The node body carried by [`Patch::Insert`].
///
/// **Phase 0 placeholder, deliberately.** `03` §6.4 names this type and no document
/// defines it — `03` §6.3's `AddLayer` names a *different* undefined type, `NewLayerSpec`.
/// That gap is registered as **OQ-03-16**. Until it is answered, and until `04` §3.3's
/// layer union exists in Rust (P1-07), an insert carries its node as an opaque JSON
/// object.
///
/// This is the honest shape: guessing at `04`'s data structures is escalate-not-decide
/// territory (CLAUDE.md §8), and the alternative — leaving `Insert` out — would break the
/// five-member vocabulary ADR-032 fixes. What is settled here is the *vocabulary*; what is
/// deferred is one variant's payload type.
// No `#[serde(transparent)]`: a single-field newtype already serializes as its inner
// value in JSON, and ts-rs cannot parse the attribute, which makes every build print a
// warning for no behavioural difference.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct LayerSpec(pub Json);

/// Layer B — the minimal write vocabulary (ADR-032; `03` §6.4).
///
/// Five members, closed. Deliberately too small to express intent: intent lives in the
/// [`crate::Command`] that produced the patch and in the history entry's label (`03`
/// §9.2). Every field named here is a property boundary.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, TS)]
#[serde(tag = "op")]
#[ts(export_to = "generated/")]
pub enum Patch {
    /// Set one property, named by a dotted path, to one JSON value.
    SetProperty {
        /// The node whose property changed.
        id: LayerId,
        /// Which property.
        prop: PropertyPath,
        /// Its new value.
        value: Json,
    },
    /// Move a node: `(parent, frac)` written as **one value** (ADR-030 rule 1). Reparent
    /// and reorder are the same operation, which is why there is no separate `SetParent`.
    SetPosition {
        /// The node that moved.
        id: LayerId,
        /// Its new position.
        position: LayerPosition,
    },
    /// Point one of a node's pixel-content slots at a blob, by content hash (ADR-031).
    SetBlobRef {
        /// The node whose pixels changed.
        id: LayerId,
        /// Which slot on that node.
        slot: BlobSlot,
        /// The content hash of the new pixel state.
        hash: ContentHash,
    },
    /// Add a node.
    Insert {
        /// The new node's id — minted by the command, never by the core's position in a
        /// list (ADR-029 rule 2).
        id: LayerId,
        /// The node's initial state.
        node: LayerSpec,
    },
    /// Remove a node.
    Delete {
        /// The node to remove.
        id: LayerId,
    },
}

impl Patch {
    /// The node this patch touches. Every patch names exactly one, which is what lets a
    /// consumer index the stream by layer without matching on the variant.
    #[must_use]
    pub const fn target(&self) -> &LayerId {
        match self {
            Self::SetProperty { id, .. }
            | Self::SetPosition { id, .. }
            | Self::SetBlobRef { id, .. }
            | Self::Insert { id, .. }
            | Self::Delete { id } => id,
        }
    }

    /// Whether this patch changes the shape of the tree, i.e. whether `03` §6.4's
    /// `structureChanged` summary flag must be set. A property-only edit leaves it false
    /// and lets the UI mirror patch one entry instead of rebuilding (`03` §7.2).
    #[must_use]
    pub const fn changes_structure(&self) -> bool {
        matches!(
            self,
            Self::SetPosition { .. } | Self::Insert { .. } | Self::Delete { .. }
        )
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::order::FracIndex;

    fn id() -> LayerId {
        LayerId::parse("01ARZ3NDEKTSV4RRFFQ69G5FAV").expect("id")
    }

    #[test]
    fn the_vocabulary_is_exactly_five_members() {
        // ADR-032: the vocabulary is five members and stays five. This test is a tripwire
        // for the `Patch::Opaque` escape hatch the ADR's revisit clause names as THE
        // failure mode — adding a variant makes it fail to compile.
        let patches = [
            Patch::SetProperty {
                id: id(),
                prop: PropertyPath::parse("blend.opacity").expect("path"),
                value: Json(json!(0.5)),
            },
            Patch::SetPosition {
                id: id(),
                position: LayerPosition::new(None, FracIndex::parse("O").expect("frac")),
            },
            Patch::SetBlobRef {
                id: id(),
                slot: BlobSlot::Tiles,
                hash: ContentHash::parse("0123456789abcdef0123456789abcdef").expect("hash"),
            },
            Patch::Insert {
                id: id(),
                node: LayerSpec(Json(json!({ "name": "Layer 1" }))),
            },
            Patch::Delete { id: id() },
        ];
        assert_eq!(patches.len(), 5);
        for p in &patches {
            // Exhaustive match, no wildcard: a sixth variant breaks the build here too.
            let named = match p {
                Patch::SetProperty { .. } => "SetProperty",
                Patch::SetPosition { .. } => "SetPosition",
                Patch::SetBlobRef { .. } => "SetBlobRef",
                Patch::Insert { .. } => "Insert",
                Patch::Delete { .. } => "Delete",
            };
            assert!(!named.is_empty());
            assert_eq!(p.target(), &id());
        }
    }

    #[test]
    fn structure_changes_are_exactly_position_insert_and_delete() {
        assert!(
            !Patch::SetProperty {
                id: id(),
                prop: PropertyPath::parse("name").expect("path"),
                value: Json(json!("x")),
            }
            .changes_structure()
        );
        assert!(Patch::Delete { id: id() }.changes_structure());
        assert!(
            Patch::SetPosition {
                id: id(),
                position: LayerPosition::new(None, FracIndex::parse("O").expect("frac")),
            }
            .changes_structure()
        );
    }

    #[test]
    fn patches_round_trip_and_tag_on_op() {
        let p = Patch::SetPosition {
            id: id(),
            position: LayerPosition::new(Some(id()), FracIndex::parse("Ab").expect("frac")),
        };
        let s = serde_json::to_string(&p).expect("serialize");
        // 03 §6.4's TypeScript union discriminates on `op`, exactly like Command.
        assert!(s.contains(r#""op":"SetPosition""#), "{s}");
        // ADR-030: (parent, frac) crosses as ONE value, not two sibling fields.
        assert!(s.contains(r#""position":{"parent":""#), "{s}");
        let back: Patch = serde_json::from_str(&s).expect("deserialize");
        assert_eq!(p, back);
    }

    #[test]
    fn blob_slots_are_camel_case_on_the_wire() {
        let s = serde_json::to_string(&BlobSlot::RealMask).expect("serialize");
        assert_eq!(s, "\"realMask\"");
    }

    #[test]
    fn property_paths_reject_empty_segments() {
        assert!(PropertyPath::parse("blend.opacity").is_ok());
        assert!(PropertyPath::parse("name").is_ok());
        assert!(PropertyPath::parse("").is_err());
        assert!(PropertyPath::parse("blend.").is_err());
        assert!(PropertyPath::parse(".blend").is_err());
        assert!(PropertyPath::parse("blend..opacity").is_err());
    }

    #[test]
    fn content_hashes_are_32_lowercase_hex() {
        assert!(ContentHash::parse("0123456789abcdef0123456789abcdef").is_ok());
        assert!(
            ContentHash::parse("0123456789ABCDEF0123456789ABCDEF").is_err(),
            "uppercase"
        );
        assert!(ContentHash::parse("0123456789abcdef").is_err(), "short");
        assert!(
            ContentHash::parse("../../etc/passwd0123456789abcdefg").is_err(),
            "path"
        );
    }

    #[test]
    fn a_bad_hash_cannot_arrive_over_the_wire() {
        let bad =
            r#"{"op":"SetBlobRef","id":"01ARZ3NDEKTSV4RRFFQ69G5FAV","slot":"tiles","hash":"nope"}"#;
        assert!(serde_json::from_str::<Patch>(bad).is_err());
    }
}
