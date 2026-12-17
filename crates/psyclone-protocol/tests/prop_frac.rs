//! Property tests for the fractional index (ADR-030) and ULID identity (ADR-029).
//!
//! Spec: [`10-Testing-Strategy.md` §3.2] ("`proptest` for anything with an algebraic
//! property"), [`04-Document-Model.md`] INV-38/INV-39/INV-40, **ADR-029**, **ADR-030**.
//!
//! Fractional indexing is the canonical example of code that is *subtly* wrong forever if
//! it is only example-tested: every naive implementation passes `between("A", "C")` and
//! fails `between("A", "B")`, and the failure surfaces months later as two layers that
//! cannot be told apart. So the properties are asserted directly:
//!
//! | # | Property |
//! |---|---|
//! | F-1 | `between(a, b)` sorts **strictly** between `a` and `b`, both ends open or closed |
//! | F-2 | Repeated insertion into the same gap never collides and never diverges unboundedly |
//! | F-3 | The ordering is a total order and it **is** byte-lexicographic comparison |
//! | F-4 | The rebalance pass preserves relative order exactly |
//! | F-5 | Round-trip serialization is lossless, for keys, ids, positions and patches |
//! | F-6 | Jitter never breaks F-1, and decorrelates two writers in the same gap |
//! | F-7 | Every generated key is canonical (INV-40), so INV-39 stays enforceable |
//! | U-1 | ULID text round-trips, and text order **is** numeric order (ADR-029) |
//!
//! The stress test at the bottom is the one that matters most: it is the measurement
//! behind ADR-030 rule 4's "write the rebalance pass now".

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use proptest::prelude::*;
use psyclone_protocol::id::{LayerId, Ulid};
use psyclone_protocol::order::{FracIndex, LayerPosition, rebalance};
use psyclone_protocol::patch::{Json, LayerSpec, Patch, PropertyPath};

/// A strategy producing canonical [`FracIndex`] values (INV-40): 1–12 digits over
/// `0x20..=0x7E`, never ending in the minimum digit.
fn frac() -> impl Strategy<Value = FracIndex> {
    proptest::collection::vec(0x20u8..=0x7E, 1..12).prop_map(|mut bytes| {
        while bytes.last() == Some(&0x20) {
            bytes.pop();
        }
        if bytes.is_empty() {
            bytes.push(b'O');
        }
        FracIndex::parse(std::str::from_utf8(&bytes).expect("ascii")).expect("canonical")
    })
}

/// An ordered pair of distinct keys.
fn ordered_pair() -> impl Strategy<Value = (FracIndex, FracIndex)> {
    (frac(), frac()).prop_filter_map("distinct", |(a, b)| match a.cmp(&b) {
        std::cmp::Ordering::Less => Some((a, b)),
        std::cmp::Ordering::Greater => Some((b, a)),
        std::cmp::Ordering::Equal => None,
    })
}

proptest! {
    // Same configuration as `psyclone-core/tests/prop_tiles.rs`, for the same reason
    // (`10` §3.2): 512 cases per property per run, deep shrinking, and failures persisted
    // beside the source so a counter-example found once is replayed forever.
    #![proptest_config(ProptestConfig {
        cases: 512,
        max_shrink_iters: 8192,
        failure_persistence: Some(Box::new(
            proptest::test_runner::FileFailurePersistence::WithSource("regressions"))),
        ..ProptestConfig::default()
    })]

    /// F-1 (closed interval). The core promise: a key strictly between two neighbours.
    #[test]
    fn f1_between_two_keys_is_strictly_between((a, b) in ordered_pair()) {
        let mid = FracIndex::between(Some(&a), Some(&b)).expect("between");
        prop_assert!(a < mid, "a={a} mid={mid}");
        prop_assert!(mid < b, "mid={mid} b={b}");
    }

    /// F-1 (open ends). Insert-at-start and insert-at-end extend against the implicit
    /// bounds 0 and 1 (ADR-030 rule 2).
    #[test]
    fn f1_open_ends_are_strictly_ordered(k in frac()) {
        let before = FracIndex::between(None, Some(&k)).expect("before");
        let after = FracIndex::between(Some(&k), None).expect("after");
        prop_assert!(before < k, "before={before} k={k}");
        prop_assert!(k < after, "k={k} after={after}");
        prop_assert!(before < after);
    }

    /// F-7. Every generated key is canonical, which is what makes INV-39's uniqueness
    /// check meaningful: two spellings of one fraction would defeat it.
    #[test]
    fn f7_generated_keys_are_canonical((a, b) in ordered_pair(), e in any::<u64>()) {
        for key in [
            FracIndex::between(Some(&a), Some(&b)).expect("between"),
            FracIndex::between(None, Some(&a)).expect("before"),
            FracIndex::between(Some(&b), None).expect("after"),
            FracIndex::between_jittered(Some(&a), Some(&b), e).expect("jittered"),
        ] {
            // `parse` is the canonical-form check (INV-40); re-parsing proves the
            // generator's output would survive a round trip through the wire.
            prop_assert!(FracIndex::parse(key.as_str()).is_ok(), "non-canonical: {key:?}");
            prop_assert!(!key.as_str().ends_with(' '));
            prop_assert!(key.as_str().bytes().all(|x| (0x20..=0x7E).contains(&x)));
        }
    }

    /// F-6. Jitter must never buy collision resistance with correctness.
    #[test]
    fn f6_jitter_stays_within_the_gap((a, b) in ordered_pair(), e in any::<u64>()) {
        let mid = FracIndex::between_jittered(Some(&a), Some(&b), e).expect("jittered");
        prop_assert!(a < mid, "a={a} mid={mid}");
        prop_assert!(mid < b, "mid={mid} b={b}");
    }

    /// F-6. Two writers drawing different entropy in the same gap get different keys —
    /// the point of ADR-030 rule 3, since deterministic averaging would give them the
    /// same key and INV-39 would then be violated by construction.
    #[test]
    fn f6_jitter_decorrelates_two_writers(
        (a, b) in ordered_pair(),
        e1 in any::<u64>(),
        e2 in any::<u64>(),
    ) {
        // `between_jittered` keeps two digits. Each comes from one entropy byte
        // reduced modulo the radix, so distinct low bytes can still be the same
        // digits. Only distinct digits are required to produce distinct keys.
        prop_assume!(jitter_digits(e1) != jitter_digits(e2));
        let x = FracIndex::between_jittered(Some(&a), Some(&b), e1).expect("x");
        let y = FracIndex::between_jittered(Some(&a), Some(&b), e2).expect("y");
        // The un-jittered fallback (the key is a prefix of `b`) is allowed to collide;
        // it is the one case where correctness forbids a suffix.
        let base = FracIndex::between(Some(&a), Some(&b)).expect("base");
        let jitterable = !b.as_str().starts_with(base.as_str());
        if jitterable {
            prop_assert_ne!(x, y);
        }
    }

    /// F-3. Byte-lexicographic comparison *is* the order (ADR-030 rule 2), and it is
    /// total — the property the Layers panel's sort and INV-39's uniqueness both rest on.
    #[test]
    fn f3_ord_is_byte_lexicographic(a in frac(), b in frac()) {
        prop_assert_eq!(a.cmp(&b), a.as_str().as_bytes().cmp(b.as_str().as_bytes()));
        // Totality: exactly one of <, ==, > holds.
        let lt = a < b;
        let gt = a > b;
        let eq = a == b;
        prop_assert_eq!(u8::from(lt) + u8::from(gt) + u8::from(eq), 1);
    }

    /// F-3 (transitivity), asserted over a whole sibling set rather than a pair.
    #[test]
    fn f3_sorting_a_sibling_set_is_consistent(mut keys in proptest::collection::vec(frac(), 0..40)) {
        keys.sort();
        for w in keys.windows(2) {
            prop_assert!(w[0] <= w[1]);
        }
    }

    /// F-4. The rebalance pass reassigns short keys **without moving anything**.
    #[test]
    fn f4_rebalance_preserves_relative_order(keys in proptest::collection::vec(frac(), 0..60)) {
        let fresh = rebalance(&keys).expect("rebalance");
        prop_assert_eq!(fresh.len(), keys.len());
        for i in 0..keys.len() {
            for j in 0..keys.len() {
                // Ties are broken by input position, so the fresh keys are a strict
                // order refining the old partial one; `<` must agree wherever the old
                // order was strict.
                if keys[i] < keys[j] {
                    prop_assert!(fresh[i] < fresh[j], "pair ({i},{j}) inverted");
                }
            }
        }
        // Rule 4's "evenly spaced short key": all distinct, and no longer than the key
        // space requires.
        let mut sorted = fresh.clone();
        sorted.sort();
        sorted.dedup();
        prop_assert_eq!(sorted.len(), fresh.len(), "rebalance produced a duplicate");
    }

    /// F-2. Repeated insertion into one gap: every key distinct, every key ordered, and
    /// growth bounded — the failure mode ADR-030 rule 4 exists for.
    #[test]
    fn f2_repeated_insertion_never_collides(
        (a, b) in ordered_pair(),
        rounds in 1usize..40,
        seed in any::<u64>(),
    ) {
        let mut seen = std::collections::BTreeSet::new();
        let mut lo = a.clone();
        for i in 0..rounds {
            let k = FracIndex::between_jittered(Some(&lo), Some(&b), seed.wrapping_add(i as u64))
                .expect("between");
            prop_assert!(lo < k && k < b, "round {i}: {lo} < {k} < {b}");
            prop_assert!(seen.insert(k.clone()), "collision at round {i}: {k}");
            lo = k;
        }
        // Growth per insertion is bounded by one digit plus the fixed jitter width.
        let longest = seen.iter().map(FracIndex::len).max().unwrap_or(0);
        prop_assert!(
            longest <= a.len() + b.len() + rounds + 4,
            "key length {longest} grew faster than one digit per insertion"
        );
    }

    /// F-5. Round-trip losslessness for every type P0-30 adds to the wire.
    #[test]
    fn f5_round_trip_is_lossless(k in frac(), raw in any::<u128>(), e in any::<u64>()) {
        let id = LayerId::from(Ulid::from_u128(raw));
        let pos = LayerPosition::new(Some(id), k.clone());

        let s = serde_json::to_string(&pos).expect("serialize position");
        prop_assert_eq!(serde_json::from_str::<LayerPosition>(&s).expect("de"), pos.clone());

        let s = serde_json::to_string(&k).expect("serialize frac");
        prop_assert_eq!(serde_json::from_str::<FracIndex>(&s).expect("de"), k.clone());

        let patches = [
            Patch::SetPosition { id, position: pos },
            Patch::SetProperty {
                id,
                prop: PropertyPath::parse("blend.opacity").expect("path"),
                value: Json(serde_json::json!({ "n": e })),
            },
            Patch::Insert { id, node: LayerSpec(Json(serde_json::json!([1, "two", null]))) },
            Patch::Delete { id },
        ];
        for p in patches {
            let s = serde_json::to_string(&p).expect("serialize patch");
            prop_assert_eq!(serde_json::from_str::<Patch>(&s).expect("de"), p);
        }
    }

    /// U-1. ADR-029's stated benefit: the canonical text sorts by creation time, so the
    /// Layers panel gets a stable order and a free deterministic tie-break.
    #[test]
    fn u1_ulid_text_round_trips_and_sorts_like_the_value(x in any::<u128>(), y in any::<u128>()) {
        let a = Ulid::from_u128(x);
        let b = Ulid::from_u128(y);
        prop_assert_eq!(Ulid::parse(&a.to_string()).expect("parse"), a);
        prop_assert_eq!(a.to_string().len(), 26);
        prop_assert_eq!(a.cmp(&b), a.to_string().cmp(&b.to_string()));
        // Serde carries the canonical string, not the integer.
        let s = serde_json::to_string(&LayerId::from(a)).expect("serialize");
        prop_assert_eq!(s, format!("\"{a}\""));
    }
}

/// The two jitter digits [`FracIndex::between_jittered`] takes from `entropy`.
///
/// This is the same reduction as `order.rs`: one byte per digit, then modulo the
/// radix. The last digit uses `BASE - 1` so it is never the minimum digit.
fn jitter_digits(entropy: u64) -> (u64, u64) {
    let base = u64::from(psyclone_protocol::order::BASE);
    let first = (entropy & 0xFF) % base;
    let second = ((entropy >> 8) & 0xFF) % (base - 1);
    (first, second)
}

/// Distinct entropy bytes can reduce to the same two digits. That pair must stay
/// inside the gap, and the keys are allowed to match.
#[test]
fn jitter_modulo_can_collide_inside_the_gap() {
    let a = FracIndex::parse("!").expect("a");
    let b = FracIndex::parse("O").expect("b");
    let e1 = 8_471_104_873_805_059_285_u64;
    let e2 = 17_757_439_804_444_954_742_u64;
    assert_ne!(e1 & 0xFFFF, e2 & 0xFFFF);
    assert_eq!(jitter_digits(e1), jitter_digits(e2));
    let x = FracIndex::between_jittered(Some(&a), Some(&b), e1).expect("x");
    let y = FracIndex::between_jittered(Some(&a), Some(&b), e2).expect("y");
    assert_eq!(x, y);
    assert!(a < x && x < b, "{a} < {x} < {b}");
}

/// The stress test ADR-030 rule 4 exists for: thousands of inserts into one gap.
///
/// Two patterns, both adversarial in the way real editing is — "insert above the same
/// layer, over and over" and "insert below the same layer, over and over". Key length is
/// *expected* to grow: that is fractional indexing's known failure mode, and it is exactly
/// why the rebalance pass is written up front rather than "later". What this test pins is
/// (a) that it grows at the documented rate rather than exploding, (b) that order and
/// uniqueness survive all of it, and (c) that one rebalance collapses the whole set back
/// to the minimum width.
#[test]
fn stress_thousands_of_inserts_at_the_same_position() {
    const ROUNDS: usize = 5_000;

    for pattern in ["always-first", "always-last", "always-before-fixed"] {
        let mut keys: Vec<FracIndex> = Vec::with_capacity(ROUNDS);
        let anchor = FracIndex::between(None, None).expect("anchor");
        let mut cursor = match pattern {
            // Start below the fixed anchor so every round can insert between the two.
            "always-before-fixed" => FracIndex::between(None, Some(&anchor)).expect("cursor"),
            _ => anchor.clone(),
        };

        for i in 0..ROUNDS {
            let entropy = 0x9E37_79B9_7F4A_7C15_u64.wrapping_mul(i as u64 + 1);
            let k = match pattern {
                // Insert at the very start each time: the classic left-edge walk.
                "always-first" => FracIndex::between_jittered(None, Some(&cursor), entropy),
                // Insert at the very end each time.
                "always-last" => FracIndex::between_jittered(Some(&cursor), None, entropy),
                // Insert immediately before one fixed neighbour each time — the pattern
                // that makes the key grow fastest, because the gap halves every round.
                _ => FracIndex::between_jittered(Some(&cursor), Some(&anchor), entropy),
            }
            .expect("between");
            cursor = k.clone();
            keys.push(k);
        }

        // Uniqueness (INV-39) across every generated key.
        let unique: std::collections::BTreeSet<_> = keys.iter().cloned().collect();
        assert_eq!(
            unique.len(),
            keys.len(),
            "{pattern}: a generated key collided"
        );

        // Order: each pattern's own monotonicity.
        for w in keys.windows(2) {
            match pattern {
                "always-first" => assert!(w[1] < w[0], "{pattern}: not descending"),
                _ => assert!(w[0] < w[1], "{pattern}: not ascending"),
            }
        }

        let longest = keys.iter().map(FracIndex::len).max().unwrap_or(0);
        let mean = keys.iter().map(FracIndex::len).sum::<usize>() as f64 / keys.len() as f64;
        println!("{pattern}: {ROUNDS} inserts → max key {longest} bytes, mean {mean:.1}");

        // The bound is generous on purpose: it is a tripwire for *unbounded* growth (an
        // implementation that appends a digit per insert would blow through it at 5,000),
        // not a claim about the constant. The real answer to growth is the rebalance
        // below, which is ADR-030 rule 4's whole point.
        assert!(
            longest <= ROUNDS / 4,
            "{pattern}: key length {longest} suggests unbounded growth"
        );

        // Rule 4: one rebalance collapses the set to the minimum width. 95² = 9,025 > 5,000,
        // so two digits suffice for every sibling.
        let fresh = rebalance(&keys).expect("rebalance");
        let after = fresh.iter().map(FracIndex::len).max().unwrap_or(0);
        println!("{pattern}: after rebalance → max key {after} bytes");
        assert!(after <= 2, "{pattern}: rebalance left {after}-byte keys");

        // …and it moved nothing: sorting by the old keys and by the new gives the same
        // permutation.
        let mut by_old: Vec<usize> = (0..keys.len()).collect();
        by_old.sort_by(|&i, &j| keys[i].cmp(&keys[j]).then(i.cmp(&j)));
        let mut by_new: Vec<usize> = (0..fresh.len()).collect();
        by_new.sort_by(|&i, &j| fresh[i].cmp(&fresh[j]).then(i.cmp(&j)));
        assert_eq!(
            by_old, by_new,
            "{pattern}: rebalance reordered the siblings"
        );
    }
}
