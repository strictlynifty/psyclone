//! Node identity — ULID newtypes, and the arena handle that is *not* an identity.
//!
//! Spec: **Spine §6** ("Core IDs: branded newtypes over a **ULID or UUIDv7**, generated
//! client-side, **immutable for the node's life**, persisted verbatim … never a counter,
//! never derived from position"), [`04-Document-Model.md` §2.2, §2.3, §3.5], INV-38, and
//! **ADR-029**, which is the reasoning.
//!
//! # Why a ULID and not a counter or an arena index
//!
//! ADR-029 rule 1: `LayerId` is a newtype over a ULID in *both* languages — 128 bits in
//! Rust, the 26-character Crockford-base-32 string in TypeScript and on the wire. Rule 2:
//! ids are immutable for the node's life and persisted verbatim; duplication and
//! copy/paste mint *new* ids because they create new nodes. Rule 3: an id is generated
//! without coordination with any external authority. Rule 4: the arena handle
//! ([`LayerHandle`]) is a **runtime accelerator** and may never leave the process.
//!
//! # Why this crate carries its own ULID rather than a dependency
//!
//! Three reasons, in order of weight, all applying ADR-025's test ("if this package were
//! abandoned tomorrow, what is our move?"):
//!
//! 1. **Purity.** ADR-032 rule 4 requires `apply` to be pure and deterministic — "no
//!    dependence on selection, active tool, wall-clock time, or an unseeded RNG". Every
//!    ULID crate's headline constructor reads the system clock and a thread-local RNG.
//!    [`Ulid::from_parts`] takes both as arguments, so a minted id is a *recorded command
//!    parameter* (`03` §6.3 rule 2) rather than something re-derived on redo.
//! 2. **The wasm target.** A clock and an RNG on `wasm32-unknown-unknown` mean
//!    `getrandom`'s `js` backend, which drags `js-sys`/`wasm-bindgen` into
//!    `psyclone-core`'s dependency graph — forbidden by `03` §2.1 and asserted by
//!    `tools/arch-check` on every CI run, and fatal to ADR-033's headless target.
//! 3. **Size.** The whole implementation is a base-32 codec over a `u128`: it is smaller
//!    than the vendoring plan a Tier-2 dependency would need.
//!
//! This is a *representation*, not an ADR-029 reopening: the decided properties (128-bit,
//! lexicographically sortable, client-generatable, 26-char canonical form) are unchanged.

use std::fmt;

use serde::{Deserialize, Serialize};

use crate::error::{PsyError, PsyErrorCode, PsyResult};
use crate::ts_brand::ts_brand;

/// Crockford base-32, the ULID alphabet: no `I`, `L`, `O` or `U`.
const CROCKFORD: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/// The canonical ULID text length: 130 bits of base-32 carrying a 128-bit value.
pub const ULID_LEN: usize = 26;

/// A ULID: a 128-bit, lexicographically sortable, client-generatable identifier.
///
/// The layout is the published one — a 48-bit big-endian millisecond timestamp followed
/// by 80 bits of randomness — which is what makes the canonical string sort by creation
/// time, giving the Layers panel a stable order and a free deterministic tie-break for two
/// ids minted in the same millisecond ([R7 §2.6](../../research/R7-collaborative-design-tools.md), ADR-029).
///
/// **There is no `Ulid::now()`.** See the module docs: the clock and the randomness are
/// arguments, because a generated id is part of a command's recorded parameters.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(into = "String", try_from = "String")]
pub struct Ulid(u128);

impl Ulid {
    /// The largest representable millisecond timestamp: 2⁴⁸ − 1 ≈ year 10889.
    pub const MAX_TIMESTAMP_MS: u64 = (1 << 48) - 1;

    /// Build a ULID from its two published components.
    ///
    /// `randomness` uses the low 80 bits; anything above them is a caller error rather
    /// than something to silently mask, so it is rejected. `timestamp_ms` is milliseconds
    /// since the Unix epoch, supplied by the caller — the core does not read a clock
    /// (ADR-032 rule 4).
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvalidDocument`] when either component is out of range.
    pub fn from_parts(timestamp_ms: u64, randomness: u128) -> PsyResult<Self> {
        if timestamp_ms > Self::MAX_TIMESTAMP_MS {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ULID timestamp exceeds 48 bits",
            )
            .with_context("timestamp_ms", timestamp_ms));
        }
        if randomness >> 80 != 0 {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "ULID randomness exceeds 80 bits",
            ));
        }
        Ok(Self((u128::from(timestamp_ms) << 80) | randomness))
    }

    /// The raw 128-bit value. Present for hashing and for `.psy` round-trip tests; the
    /// canonical *external* form is always [`Ulid::to_string`].
    #[must_use]
    pub const fn to_u128(self) -> u128 {
        self.0
    }

    /// Reconstruct from a raw 128-bit value.
    #[must_use]
    pub const fn from_u128(v: u128) -> Self {
        Self(v)
    }

    /// Milliseconds since the Unix epoch, from the high 48 bits.
    #[must_use]
    #[allow(clippy::cast_possible_truncation)] // 48 bits, shifted down: fits u64 by construction
    pub const fn timestamp_ms(self) -> u64 {
        (self.0 >> 80) as u64
    }

    /// The low 80 bits.
    #[must_use]
    pub const fn randomness(self) -> u128 {
        self.0 & ((1 << 80) - 1)
    }

    /// Parse the canonical 26-character uppercase Crockford-base-32 form.
    ///
    /// Deliberately strict: no lowercase, no `I`/`L`→`1` or `O`→`0` folding, no hyphens.
    /// A wire contract that accepts several spellings of one value makes INV-38's
    /// byte-for-byte round-trip requirement unenforceable.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvalidDocument`] on a wrong length, a character outside the
    /// alphabet, or a leading character above `7` (which would overflow 128 bits).
    pub fn parse(s: &str) -> PsyResult<Self> {
        let bytes = s.as_bytes();
        if bytes.len() != ULID_LEN {
            return Err(PsyError::new(
                PsyErrorCode::InvalidDocument,
                "a ULID is exactly 26 characters",
            )
            .with_context("value", s)
            .with_context("length", bytes.len() as u32));
        }
        let mut value: u128 = 0;
        for (i, &b) in bytes.iter().enumerate() {
            let Some(digit) = CROCKFORD.iter().position(|&c| c == b) else {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "character outside the Crockford base-32 alphabet",
                )
                .with_context("value", s)
                .with_context("offset", i as u32));
            };
            // 26 × 5 = 130 bits for a 128-bit value, so the first digit carries 3 bits.
            if i == 0 && digit > 7 {
                return Err(PsyError::new(
                    PsyErrorCode::InvalidDocument,
                    "ULID overflows 128 bits: the first character must be 0..=7",
                )
                .with_context("value", s));
            }
            value = (value << 5) | digit as u128;
        }
        Ok(Self(value))
    }
}

impl fmt::Display for Ulid {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut out = [b'0'; ULID_LEN];
        for (i, slot) in out.iter_mut().enumerate() {
            let shift = 5 * (ULID_LEN - 1 - i);
            let digit = ((self.0 >> shift) & 0x1F) as usize;
            // `digit` is masked to 5 bits and CROCKFORD has 32 entries, so this cannot
            // fail; `get` rather than indexing keeps `indexing_slicing` clean.
            if let Some(&c) = CROCKFORD.get(digit) {
                *slot = c;
            }
        }
        // Every byte written is from CROCKFORD, i.e. ASCII.
        f.write_str(core::str::from_utf8(&out).unwrap_or("<invalid ulid>"))
    }
}

impl From<Ulid> for String {
    fn from(v: Ulid) -> Self {
        v.to_string()
    }
}

impl TryFrom<String> for Ulid {
    type Error = PsyError;
    fn try_from(v: String) -> Result<Self, Self::Error> {
        Self::parse(&v)
    }
}

impl std::str::FromStr for Ulid {
    type Err = PsyError;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}

/// Declare a ULID newtype plus its TypeScript brand.
///
/// The TypeScript side of these ids is a **branded string** (`04` §2.2, Spine §6: "never
/// bare strings"); [`crate::ts_brand`] explains why that impl is written rather than
/// derived, and why it is emitted from the library rather than from the generator binary.
macro_rules! ulid_newtype {
    ($(#[$meta:meta])* $name:ident, $file:literal, $docs:literal) => {
        $(#[$meta])*
        #[derive(
            Clone, Copy, Debug, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize,
        )]
        #[serde(transparent)]
        pub struct $name(pub Ulid);

        impl $name {
            /// The underlying ULID.
            #[must_use]
            pub const fn ulid(self) -> Ulid {
                self.0
            }

            /// Parse the canonical 26-character form. See [`Ulid::parse`].
            ///
            /// # Errors
            ///
            /// [`PsyErrorCode::InvalidDocument`] when the text is not a canonical ULID.
            pub fn parse(s: &str) -> PsyResult<Self> {
                Ulid::parse(s).map(Self)
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                self.0.fmt(f)
            }
        }

        impl From<Ulid> for $name {
            fn from(v: Ulid) -> Self {
                Self(v)
            }
        }

        impl std::str::FromStr for $name {
            type Err = PsyError;
            fn from_str(s: &str) -> Result<Self, Self::Err> {
                Self::parse(s)
            }
        }

        ts_brand!($name, stringify!($name), $file, $docs);
    };
}

ulid_newtype!(
    /// THE identity of a layer, in both languages (ADR-029 rule 1).
    ///
    /// A ULID: 128 bits, generated without coordination with any external authority,
    /// **immutable for the node's life**, persisted verbatim, serialized as the
    /// 26-character Crockford-base-32 string. Never a counter, never an arena index,
    /// never derived from position. `ExternalLayerId` is retired as a separate name — it
    /// *was* this type.
    LayerId,
    "generated/LayerId.ts",
    "/**\n * THE identity of a layer. A 26-character Crockford-base-32 ULID, generated\n * without coordination with any external authority, IMMUTABLE for the node's life,\n * and persisted verbatim. Never a counter, never an arena index, never positional.\n * `04` §2.2; Spine §6; ADR-029.\n */\n"
);

ulid_newtype!(
    /// The identity of a document (ADR-029 rule 1: "the same rule binds `DocumentId`").
    DocumentId,
    "generated/DocumentId.ts",
    "/**\n * The identity of a document. Same rules as `LayerId`: a 26-character ULID,\n * client-generated, immutable, persisted verbatim. `04` §2.2; ADR-029.\n */\n"
);

ulid_newtype!(
    /// The identity of a history entry (ADR-029 rule 1: "…and `HistoryEntryId`").
    ///
    /// `03` §9.6 had already ruled that history must key on a stable external id rather
    /// than on an arena handle; ADR-029 generalises that ruling to every node.
    HistoryEntryId,
    "generated/HistoryEntryId.ts",
    "/**\n * The identity of a history entry. A 26-character ULID; `03` §9.2, §9.6.\n * ADR-029 generalises §9.6's history-only ruling to every node.\n */\n"
);

/// Arena index + generation. **A runtime accelerator, not an identity** (ADR-029 rule 4).
///
/// Valid only inside one process, for one load of one document. `LayerArena` (`04` §3.5)
/// keeps a `HashMap<LayerId, LayerHandle>` and resolves `LayerId → LayerHandle` once at
/// the command-batch boundary; the hot code inside a batch then works in handles. The
/// generation counter exists so a stale handle is *detectable* within a session — it was
/// never an identity, which is what closed OQ-04-13.
///
/// # It cannot reach the wire, by construction
///
/// This type implements **neither `Serialize`, `Deserialize` nor `TS`**, so a
/// `LayerHandle` in a wire struct, a `.psy` manifest, an undo entry or a change
/// notification is a *compile error* rather than a silently-serialized field. That is
/// strictly stronger than `#[serde(skip)]`, which only removes a field that had already
/// been allowed to exist. A struct that legitimately holds handles as a derived runtime
/// index marks the field `#[serde(skip)]` — exactly as `04` §3.5 writes it:
///
/// ```ignore
/// pub struct Document {
///     /// DERIVED index: roots in `frac` order, rebuilt from `Layer.position`.
///     #[serde(skip)]
///     pub roots: Vec<LayerHandle>,
/// }
/// ```
///
/// `tools/arch-check` asserts the other half — that no generated TypeScript in
/// `packages/shared-types` mentions it (INV-41).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub struct LayerHandle {
    /// Dense slot index into the arena.
    pub index: u32,
    /// Bumped when the slot is freed, so a stale handle is detectable.
    pub generation: u32,
}

impl LayerHandle {
    /// Construct a handle. Only an arena should call this.
    #[must_use]
    pub const fn new(index: u32, generation: u32) -> Self {
        Self { index, generation }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use ts_rs::TS;

    use super::*;

    /// The ULID specification's canonical example string.
    const KNOWN: &str = "01ARZ3NDEKTSV4RRFFQ69G5FAV";

    /// `KNOWN`'s timestamp, derived independently rather than quoted: the first ten
    /// characters `01ARZ3NDEK` are Crockford digits 0,1,10,24,31,3,21,13,14,19, and
    /// folding them base-32 gives 1,469,922,850,259 — the top 48 bits of the value.
    const KNOWN_TIMESTAMP_MS: u64 = 1_469_922_850_259;

    #[test]
    fn canonical_form_round_trips() {
        let u = Ulid::parse(KNOWN).expect("parse");
        assert_eq!(u.to_string(), KNOWN);
    }

    #[test]
    fn timestamp_and_randomness_split_at_48_bits() {
        let u = Ulid::parse(KNOWN).expect("parse");
        assert_eq!(u.timestamp_ms(), KNOWN_TIMESTAMP_MS);
        let rebuilt = Ulid::from_parts(u.timestamp_ms(), u.randomness()).expect("rebuild");
        assert_eq!(rebuilt, u);
    }

    #[test]
    fn parse_rejects_the_ways_a_ulid_can_be_wrong() {
        assert!(Ulid::parse("").is_err(), "empty");
        assert!(Ulid::parse(&KNOWN[..25]).is_err(), "short");
        assert!(Ulid::parse(&format!("{KNOWN}A")).is_err(), "long");
        // I, L, O and U are not in the alphabet.
        assert!(Ulid::parse("01ARZ3NDEKTSV4RRFFQ69G5FAI").is_err(), "I");
        assert!(Ulid::parse("01ARZ3NDEKTSV4RRFFQ69G5FAU").is_err(), "U");
        // Strict about case: the canonical form is uppercase.
        assert!(Ulid::parse(&KNOWN.to_lowercase()).is_err(), "lowercase");
        // 26 × 5 = 130 bits; a leading digit above 7 would need more than 128.
        assert!(
            Ulid::parse("81ARZ3NDEKTSV4RRFFQ69G5FAV").is_err(),
            "overflow"
        );
        assert!(
            Ulid::parse("ZZZZZZZZZZZZZZZZZZZZZZZZZZ").is_err(),
            "max overflow"
        );
    }

    #[test]
    fn out_of_range_components_are_errors_not_wrapped_values() {
        assert!(Ulid::from_parts(Ulid::MAX_TIMESTAMP_MS + 1, 0).is_err());
        assert!(Ulid::from_parts(0, 1 << 80).is_err());
        assert!(Ulid::from_parts(Ulid::MAX_TIMESTAMP_MS, (1 << 80) - 1).is_ok());
    }

    /// ADR-029's stated benefit: "lexicographically sortable by creation time, which the
    /// Layers panel already wants and which gives a free deterministic tie-break".
    #[test]
    fn string_order_matches_numeric_order() {
        let a = Ulid::from_parts(1, 0).expect("a");
        let b = Ulid::from_parts(1, 1).expect("b");
        let c = Ulid::from_parts(2, 0).expect("c");
        assert!(a < b && b < c);
        assert!(a.to_string() < b.to_string());
        assert!(b.to_string() < c.to_string());
    }

    #[test]
    fn layer_id_serializes_as_the_bare_canonical_string() {
        let id = LayerId::parse(KNOWN).expect("parse");
        let s = serde_json::to_string(&id).expect("serialize");
        assert_eq!(s, format!("\"{KNOWN}\""));
        let back: LayerId = serde_json::from_str(&s).expect("deserialize");
        assert_eq!(back, id);
    }

    #[test]
    fn a_bad_id_on_the_wire_is_an_error_not_a_panic() {
        let e = serde_json::from_str::<LayerId>("\"nope\"");
        assert!(e.is_err());
    }

    #[test]
    fn the_typescript_declaration_is_a_branded_string() {
        assert_eq!(
            <LayerId as TS>::decl(),
            "type LayerId = string & { readonly __brand: \"LayerId\" };"
        );
        assert_eq!(<DocumentId as TS>::inline(), "DocumentId");
    }
}
