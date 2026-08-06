//! Sibling order — the base-95 fractional index and the position property it lives in.
//!
//! Spec: **Spine §6** ("Sibling order: a **fractional index** — a base-95 printable-ASCII
//! string, arbitrary precision. `(parent_id, frac_index)` is stored as **one atomic
//! property**, never as two independent fields"), [`04-Document-Model.md` §2.2, §2.3,
//! §3.1], INV-39/INV-40/INV-41, and **ADR-030**, which is the reasoning.
//!
//! # The scheme, in one paragraph
//!
//! A [`FracIndex`] is a string over the 95 printable ASCII code points `0x20..=0x7E`, read
//! as the fractional digits of a value in `(0, 1)` with the leading `0.` omitted, at
//! arbitrary precision (ADR-030 rule 2). Ordering is byte-wise lexicographic comparison,
//! which is why the canonical form forbids a trailing minimum digit (INV-40): `"A"` and
//! `"A "` would otherwise denote the same fraction and INV-39's uniqueness check would be
//! unenforceable. [`FracIndex::between`] inserts between two neighbours; either end may be
//! open. Reordering a layer is therefore **one property write on the moved layer**, not an
//! O(n) rewrite of a shared child array — the raster-editor payoff ADR-030 is adopted for.
//!
//! # Two things ADR-030 requires up front, and this module implements now
//!
//! * **Jitter (rule 3).** Deterministic averaging makes two participants inserting into
//!   the same gap produce identical keys; [`FracIndex::between_jittered`] appends a random
//!   low-order suffix so collisions are vanishingly unlikely. The entropy is an
//!   *argument*: it is drawn from the core's seeded deterministic stream and recorded in
//!   the command (`03` §6.3 rule 2), never re-derived on redo, so replay stays
//!   bit-identical (ADR-032 rule 4).
//! * **The rebalance pass (rule 4).** [`rebalance`] reassigns every sibling an evenly
//!   spaced short key, preserving relative order exactly. It exists now rather than later
//!   because key growth under repeated insertion at one spot is fractional indexing's
//!   known failure mode; `crates/psyclone-protocol/tests/prop_frac.rs` measures it.

use std::fmt;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::{PsyError, PsyErrorCode, PsyResult};
use crate::id::LayerId;
use crate::ts_brand::ts_brand;

/// The smallest legal digit byte — ASCII space, digit value 0.
pub const MIN_BYTE: u8 = 0x20;
/// The largest legal digit byte — ASCII `~`, digit value 94.
pub const MAX_BYTE: u8 = 0x7E;
/// The radix: 95 printable ASCII code points (ADR-030 rule 2).
pub const BASE: u32 = 95;

/// One past [`MAX_BYTE`], used as the exclusive upper bound "1.0" at a digit position.
const LIMIT: u16 = MAX_BYTE as u16 + 1;

/// How many digits of jitter a generated key carries (ADR-030 rule 3).
///
/// Two digits give a 1-in-95² ≈ 1-in-9,025 chance that two uncoordinated writers pick the
/// same key in the same gap, against a fixed two-byte cost per generated key. The number
/// is a tuning knob, not a wire constant: it changes nothing about how a key is read.
pub const JITTER_DIGITS: usize = 2;

/// A base-95 printable-ASCII fractional index, arbitrary precision (ADR-030 rule 2).
///
/// `Ord` is byte-wise lexicographic and **is** the sibling render order. The canonical
/// form (INV-40) is: non-empty, every byte in `0x20..=0x7E`, and the last byte is not
/// `0x20`. [`FracIndex::parse`] is the only way to build one from text, so a value of this
/// type is canonical by construction — including one that arrived over the wire, because
/// `serde` routes deserialization through the same check.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(into = "String", try_from = "String")]
pub struct FracIndex(Box<str>);

impl FracIndex {
    /// Validate and wrap a fractional-index string (INV-40).
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] when the text is empty, contains a byte
    /// outside `0x20..=0x7E`, or ends in the minimum digit — the three ways a key can be
    /// non-canonical, and therefore the three ways two distinct strings could denote one
    /// fraction and defeat INV-39.
    pub fn parse(s: &str) -> PsyResult<Self> {
        let bytes = s.as_bytes();
        if bytes.is_empty() {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "INV-40: a frac index is non-empty",
            ));
        }
        if let Some(pos) = bytes
            .iter()
            .position(|b| !(MIN_BYTE..=MAX_BYTE).contains(b))
        {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "INV-40: a frac index digit is outside 0x20..=0x7E",
            )
            .with_context("value", s)
            .with_context("offset", pos as u32));
        }
        if bytes.last() == Some(&MIN_BYTE) {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "INV-40: a frac index does not end in the minimum digit",
            )
            .with_context("value", s));
        }
        Ok(Self(s.into()))
    }

    /// The canonical text.
    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }

    /// Length in digits. The number the rebalance trigger watches (ADR-030's revisit
    /// clause names "past ~32 bytes at the median" as the signal that the trigger is
    /// wrong, not that the scheme is).
    #[must_use]
    pub fn len(&self) -> usize {
        self.0.len()
    }

    /// Never true — a canonical key is non-empty. Present because clippy asks for it
    /// wherever `len` exists, and because "is this key empty?" should have one answer.
    #[must_use]
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// A key strictly between `a` and `b`. Either end may be open: `None` for `a` means
    /// "before every sibling" (the implicit lower bound 0), `None` for `b` means "after
    /// every sibling" (the implicit upper bound 1). `between(None, None)` is the key for
    /// the first child of an empty parent.
    ///
    /// The result is the shortest key the digit-wise average produces; it is **not**
    /// jittered. Use [`FracIndex::between_jittered`] for a key that will be written into a
    /// document (ADR-030 rule 3).
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] when `a >= b`. This returns rather than
    /// panics deliberately: ADR-021 rule 2 makes every fallible core operation a
    /// `Result`, and CLAUDE.md §9 records what a panic costs on the wasm target.
    pub fn between(a: Option<&Self>, b: Option<&Self>) -> PsyResult<Self> {
        if let (Some(lo), Some(hi)) = (a, b)
            && lo >= hi
        {
            return Err(PsyError::new(
                PsyErrorCode::InvariantViolation,
                "frac index bounds are not strictly ordered",
            )
            .with_context("a", lo.as_str())
            .with_context("b", hi.as_str()));
        }
        let mut out = Vec::with_capacity(8);
        Self::midpoint(
            a.map_or(&[][..], |v| v.0.as_bytes()),
            b.map(|v| v.0.as_bytes()),
            &mut out,
        )?;
        // Every byte pushed comes from the 0x20..=0x7E range by construction.
        let text = String::from_utf8(out).map_err(|_| {
            PsyError::new(PsyErrorCode::Internal, "frac index digits were not ASCII")
        })?;
        Self::parse(&text)
    }

    /// [`FracIndex::between`] plus ADR-030 rule 3's jitter.
    ///
    /// `entropy` is one draw from the core's seeded deterministic stream (`05` §2.7, `06`
    /// §2.9). It is an argument rather than an ambient RNG so that `apply` stays pure and
    /// deterministic (ADR-032 rule 4) and so that the generated key is a *recorded command
    /// parameter* rather than something re-derived on redo (`03` §6.3 rule 2).
    ///
    /// The suffix is appended only when it is provably safe — that is, when the un-jittered
    /// key is not a prefix of `b`. If it is a prefix, appending could overshoot `b`, so the
    /// un-jittered key is returned unchanged: jitter is a collision *probability*
    /// reduction, and it never gets to cost correctness.
    ///
    /// # Errors
    ///
    /// As [`FracIndex::between`].
    pub fn between_jittered(a: Option<&Self>, b: Option<&Self>, entropy: u64) -> PsyResult<Self> {
        let base = Self::between(a, b)?;
        let safe = b.is_none_or(|hi| !hi.0.as_bytes().starts_with(base.0.as_bytes()));
        if !safe {
            return Ok(base);
        }
        let mut bytes = base.0.into_string().into_bytes();
        for k in 0..JITTER_DIGITS {
            let draw = (entropy >> (k * 8)) & 0xFF;
            let digit = if k + 1 == JITTER_DIGITS {
                // The last digit must not be the minimum one, or the key is not canonical
                // (INV-40). 1..=94 rather than 0..=94.
                (draw % u64::from(BASE - 1)) + 1
            } else {
                draw % u64::from(BASE)
            };
            #[allow(clippy::cast_possible_truncation)] // digit < 95, MIN_BYTE + 94 = MAX_BYTE
            bytes.push(MIN_BYTE + digit as u8);
        }
        let text = String::from_utf8(bytes).map_err(|_| {
            PsyError::new(PsyErrorCode::Internal, "frac index digits were not ASCII")
        })?;
        Self::parse(&text)
    }

    /// `count` keys, evenly spaced across `(0, 1)`, strictly increasing, all of the
    /// minimum width that fits — the output of ADR-030 rule 4's rebalance.
    ///
    /// # Errors
    ///
    /// [`PsyErrorCode::InvariantViolation`] when `count` is large enough that the required
    /// key width overflows the arithmetic (far beyond `04`'s modelled document range).
    pub fn evenly_spaced(count: usize) -> PsyResult<Vec<Self>> {
        if count == 0 {
            return Ok(Vec::new());
        }
        let n = count as u128;
        // Smallest width whose key space is bigger than the population.
        let mut width: u32 = 1;
        let mut span: u128 = u128::from(BASE);
        while span <= n {
            width += 1;
            span = span
                .checked_mul(u128::from(BASE))
                .ok_or_else(|| overflow(count))?;
        }
        let step = span / (n + 1); // >= 1 because span > n
        let mut out = Vec::with_capacity(count);
        for i in 1..=n {
            out.push(Self::from_scaled(i * step, width)?);
        }
        Ok(out)
    }

    /// Encode `value` as `width` base-95 digits, then drop trailing minimum digits so the
    /// key is canonical (INV-40). Dropping them does not change the fraction's value, so
    /// it cannot change the order.
    fn from_scaled(value: u128, width: u32) -> PsyResult<Self> {
        let mut bytes = Vec::with_capacity(width as usize);
        for i in (0..width).rev() {
            let place = u128::from(BASE)
                .checked_pow(i)
                .ok_or_else(|| overflow(width as usize))?;
            #[allow(clippy::cast_possible_truncation)] // % BASE < 95
            let digit = ((value / place) % u128::from(BASE)) as u8;
            bytes.push(MIN_BYTE + digit);
        }
        while bytes.last() == Some(&MIN_BYTE) {
            bytes.pop();
        }
        let text = String::from_utf8(bytes).map_err(|_| {
            PsyError::new(PsyErrorCode::Internal, "frac index digits were not ASCII")
        })?;
        Self::parse(&text)
    }

    /// The digit-wise average of two fractional-digit strings, written into `out`.
    ///
    /// `a` is the lower bound's digits (empty = the implicit 0); `b` is the upper bound's
    /// digits, or `None` for the implicit 1. The loop is iterative rather than recursive
    /// on purpose: key length is unbounded under an adversarial insert pattern until a
    /// rebalance runs, and a recursion whose depth is the key length is a stack overflow
    /// waiting for a long-lived document.
    fn midpoint(mut a: &[u8], mut b: Option<&[u8]>, out: &mut Vec<u8>) -> PsyResult<()> {
        loop {
            if let Some(hi) = b {
                // Skip the shared prefix. `a` is padded with the minimum digit, which is
                // what makes "0.A" and "0.A?" comparable digit by digit.
                let mut n = 0usize;
                while n < hi.len() && a.get(n).copied().unwrap_or(MIN_BYTE) == hi[n] {
                    n += 1;
                }
                if n > 0 {
                    if n >= hi.len() {
                        // `a` matched all of `b`, so a >= b — rejected by the caller's
                        // ordering check. Reachable only from a corrupt key pair.
                        return Err(PsyError::new(
                            PsyErrorCode::InvariantViolation,
                            "frac index bounds are not strictly ordered",
                        ));
                    }
                    out.extend_from_slice(hi.get(..n).unwrap_or_default());
                    a = a.get(n..).unwrap_or_default();
                    b = hi.get(n..);
                }
            }
            let lo_digit = u16::from(a.first().copied().unwrap_or(MIN_BYTE));
            let hi_digit = match b {
                Some(hi) => u16::from(hi.first().copied().unwrap_or(MIN_BYTE)),
                None => LIMIT,
            };
            if hi_digit <= lo_digit {
                return Err(PsyError::new(
                    PsyErrorCode::InvariantViolation,
                    "frac index bounds are not strictly ordered",
                ));
            }
            if hi_digit - lo_digit > 1 {
                // Room between the two digits: take the midpoint and stop. It is strictly
                // greater than `lo_digit`, so it is never the minimum digit, so the key is
                // canonical.
                #[allow(clippy::cast_possible_truncation)] // both operands <= 0x7F
                out.push(((lo_digit + hi_digit) / 2) as u8);
                return Ok(());
            }
            // The digits are consecutive: there is nothing between them at this position.
            match b {
                // `b` has more digits, so `b`'s own first digit is strictly between —
                // it is greater than `a`'s and shorter than `b`.
                Some(hi) if hi.len() > 1 => {
                    #[allow(clippy::cast_possible_truncation)] // hi_digit is a real byte
                    out.push(hi_digit as u8);
                    return Ok(());
                }
                // Otherwise descend: copy `a`'s digit and continue against the open upper
                // bound. Each pass consumes one digit of `a`, and an exhausted `a` lands
                // in the branch above, so this terminates.
                _ => {
                    #[allow(clippy::cast_possible_truncation)] // lo_digit is a real byte
                    out.push(lo_digit as u8);
                    a = a.get(1..).unwrap_or_default();
                    b = None;
                }
            }
        }
    }
}

fn overflow(count: usize) -> PsyError {
    PsyError::new(
        PsyErrorCode::InvariantViolation,
        "frac index key space overflowed",
    )
    .with_context("count", count as u64)
}

/// ADR-030 rule 4 — the rebalance pass.
///
/// Reassigns every sibling an evenly spaced short key **preserving relative order
/// exactly**, and returns the new keys positionally aligned with the input. It runs on
/// save and on explicit request, and it is a normal undoable structural command (the
/// command itself is P1-36's business; the algorithm is here because the type is).
///
/// Equal keys — an INV-39 violation, which `04` §10 says is *repaired* rather than refused
/// on import — are broken by input position, so the incoming order survives the repair.
///
/// # Errors
///
/// As [`FracIndex::evenly_spaced`].
pub fn rebalance(keys: &[FracIndex]) -> PsyResult<Vec<FracIndex>> {
    let fresh = FracIndex::evenly_spaced(keys.len())?;
    let mut order: Vec<usize> = (0..keys.len()).collect();
    // Sort by key, then by original position: a stable tie-break is what makes the
    // duplicate-key repair preserve the incoming order.
    order.sort_by(|&x, &y| match (keys.get(x), keys.get(y)) {
        (Some(kx), Some(ky)) => kx.cmp(ky).then(x.cmp(&y)),
        _ => x.cmp(&y),
    });
    let mut out = vec![None; keys.len()];
    for (rank, &original) in order.iter().enumerate() {
        if let (Some(slot), Some(key)) = (out.get_mut(original), fresh.get(rank)) {
            *slot = Some(key.clone());
        }
    }
    out.into_iter()
        .map(|slot| {
            slot.ok_or_else(|| {
                PsyError::new(
                    PsyErrorCode::Internal,
                    "rebalance failed to assign every sibling a key",
                )
            })
        })
        .collect()
}

impl fmt::Display for FracIndex {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl From<FracIndex> for String {
    fn from(v: FracIndex) -> Self {
        v.0.into_string()
    }
}

impl TryFrom<String> for FracIndex {
    type Error = PsyError;
    fn try_from(v: String) -> Result<Self, Self::Error> {
        Self::parse(&v)
    }
}

impl std::str::FromStr for FracIndex {
    type Err = PsyError;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        Self::parse(s)
    }
}

ts_brand!(
    FracIndex,
    "FracIndex",
    "generated/FracIndex.ts",
    "/**\n * Sibling order. A string over the 95 printable ASCII code points 0x20..0x7E,\n * read as the fractional digits of a value in (0,1) with the leading \"0.\"\n * omitted, at arbitrary precision. Ordering is byte-wise lexicographic\n * comparison; insert-between averages the neighbours. `04` §2.2; ADR-030.\n */\n"
);

/// Where a layer sits: `(parent, frac)` as **one atomic property** (ADR-030 rule 1).
///
/// The two components are read and written together and are never assigned
/// independently. [R7 §2.6](../../research/R7-collaborative-design-tools.md) names the
/// failure mode a separate write produces: *"an object claiming a parent it has no valid
/// index in."* Reparent and reorder are therefore the same operation, and both are the
/// single patch [`crate::patch::Patch::SetPosition`].
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export_to = "generated/")]
pub struct LayerPosition {
    /// The containing group, or `None` for a root layer.
    pub parent: Option<LayerId>,
    /// Sibling order within that parent. Unique among siblings (INV-39).
    pub frac: FracIndex,
}

impl LayerPosition {
    /// Build a position. The constructor exists so that the two components are always
    /// supplied together — there is deliberately no setter for either half.
    #[must_use]
    pub const fn new(parent: Option<LayerId>, frac: FracIndex) -> Self {
        Self { parent, frac }
    }
}

#[cfg(test)]
#[allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    fn f(s: &str) -> FracIndex {
        FracIndex::parse(s).expect("canonical key")
    }

    #[test]
    fn canonical_form_is_inv_40() {
        assert!(FracIndex::parse("").is_err(), "empty");
        assert!(FracIndex::parse("A ").is_err(), "trailing minimum digit");
        assert!(FracIndex::parse("A\u{7f}").is_err(), "0x7F is out of range");
        assert!(FracIndex::parse("A\u{1f}").is_err(), "0x1F is out of range");
        assert!(
            FracIndex::parse(" A").is_ok(),
            "leading minimum digit is fine"
        );
        assert!(FracIndex::parse("~").is_ok());
    }

    #[test]
    fn both_ends_open_gives_the_middle_of_the_space() {
        // digit 47 of 95 → 0x20 + 47 = 0x4F = 'O'.
        assert_eq!(FracIndex::between(None, None).expect("mid").as_str(), "O");
    }

    #[test]
    fn one_end_open_extends_against_the_implicit_bound() {
        let mid = f("O");
        let before = FracIndex::between(None, Some(&mid)).expect("before");
        let after = FracIndex::between(Some(&mid), None).expect("after");
        assert!(before < mid && mid < after, "{before} {mid} {after}");
    }

    #[test]
    fn between_is_strictly_between_for_adjacent_digits() {
        // Consecutive digits have nothing between them at that position, so the key must
        // grow. This is the branch that is wrong in every naive implementation.
        let a = f("A");
        let b = f("B");
        let mid = FracIndex::between(Some(&a), Some(&b)).expect("mid");
        assert!(a < mid && mid < b, "a={a} mid={mid} b={b}");
        assert!(mid.len() > 1);
    }

    #[test]
    fn between_handles_a_shared_prefix() {
        let a = f("AB");
        let b = f("AC");
        let mid = FracIndex::between(Some(&a), Some(&b)).expect("mid");
        assert!(a < mid && mid < b, "a={a} mid={mid} b={b}");
        assert!(mid.as_str().starts_with("AB"), "{mid}");
    }

    #[test]
    fn between_at_the_top_of_the_range_keeps_climbing() {
        let a = f("~~");
        let after = FracIndex::between(Some(&a), None).expect("after");
        assert!(after > a, "{after} !> {a}");
        assert!(after.as_str().starts_with("~~"));
    }

    #[test]
    fn out_of_order_bounds_are_an_error_not_a_panic() {
        let a = f("B");
        let b = f("A");
        assert!(FracIndex::between(Some(&a), Some(&b)).is_err());
        assert!(FracIndex::between(Some(&a), Some(&a)).is_err());
    }

    #[test]
    fn jitter_stays_strictly_between_and_varies_with_entropy() {
        let a = f("A");
        let b = f("C");
        let x = FracIndex::between_jittered(Some(&a), Some(&b), 0x1234_5678).expect("x");
        let y = FracIndex::between_jittered(Some(&a), Some(&b), 0x8765_4321).expect("y");
        assert!(a < x && x < b, "{x}");
        assert!(a < y && y < b, "{y}");
        assert_ne!(x, y, "jitter must decorrelate two writers in the same gap");
    }

    #[test]
    fn jitter_is_skipped_when_it_could_overshoot() {
        // between("AB", "AC") = "AB<mid>"; the un-jittered key is not a prefix of "AC", so
        // this case *is* jittered. The prefix case is the one to pin: an upper bound that
        // extends the generated key.
        let a = f("A");
        let b = f("AB");
        let base = FracIndex::between(Some(&a), Some(&b)).expect("base");
        let jittered = FracIndex::between_jittered(Some(&a), Some(&b), u64::MAX).expect("j");
        assert!(a < jittered && jittered < b, "{jittered}");
        if b.as_str().starts_with(base.as_str()) {
            assert_eq!(base, jittered, "jitter must not overshoot the upper bound");
        }
    }

    #[test]
    fn evenly_spaced_is_sorted_short_and_the_right_length() {
        let keys = FracIndex::evenly_spaced(1000).expect("spaced");
        assert_eq!(keys.len(), 1000);
        for w in keys.windows(2) {
            assert!(w[0] < w[1], "{} !< {}", w[0], w[1]);
        }
        // 95² = 9025 > 1000, so two digits suffice.
        assert!(keys.iter().all(|k| k.len() <= 2), "keys grew unexpectedly");
        assert!(FracIndex::evenly_spaced(0).expect("zero").is_empty());
    }

    #[test]
    fn rebalance_preserves_relative_order() {
        let keys = vec![f("A"), f("C"), f("B"), f("~")];
        let fresh = rebalance(&keys).expect("rebalance");
        assert_eq!(fresh.len(), keys.len());
        // Ranks must match: A < B < C < ~ in both.
        let rank = |v: &Vec<FracIndex>, i: usize| v.iter().filter(|k| *k < &v[i]).count();
        for i in 0..keys.len() {
            assert_eq!(rank(&keys, i), rank(&fresh, i), "layer {i} moved");
        }
    }

    #[test]
    fn rebalance_repairs_duplicates_by_input_order() {
        // `04` §10: "a duplicate or missing frac is reassigned by a rebalance over that
        // parent's children preserving the incoming order".
        let keys = vec![f("B"), f("B"), f("A")];
        let fresh = rebalance(&keys).expect("rebalance");
        assert!(fresh[2] < fresh[0], "the smaller key must stay smallest");
        assert!(fresh[0] < fresh[1], "the tie must break by input position");
    }

    #[test]
    fn position_round_trips_as_one_property() {
        let pos = LayerPosition::new(
            Some(LayerId::parse("01ARZ3NDEKTSV4RRFFQ69G5FAV").expect("id")),
            f("O"),
        );
        let s = serde_json::to_string(&pos).expect("serialize");
        assert!(s.contains("\"parent\""), "{s}");
        assert!(s.contains("\"frac\":\"O\""), "{s}");
        let back: LayerPosition = serde_json::from_str(&s).expect("deserialize");
        assert_eq!(pos, back);
    }

    #[test]
    fn a_non_canonical_key_cannot_arrive_over_the_wire() {
        assert!(serde_json::from_str::<FracIndex>("\"A \"").is_err());
        assert!(serde_json::from_str::<FracIndex>("\"\"").is_err());
        assert!(serde_json::from_str::<FracIndex>("\"A\"").is_ok());
    }

    #[test]
    fn root_position_serializes_parent_as_null() {
        let pos = LayerPosition::new(None, f("O"));
        let s = serde_json::to_string(&pos).expect("serialize");
        assert!(s.contains("\"parent\":null"), "{s}");
    }
}
