# 10 — Testing Strategy

> **Status:** Draft. Conforms to [`_SPINE.md`](./_SPINE.md) including amendments **§2a A1–A7**.
> **Owns:** the test pyramid, the numerical-conformance harness, the golden-image policy and its anti-circularity rules, cross-boundary integration testing, the performance-regression gate, test-data management, the CI matrix, and the phase-by-phase test-infrastructure plan.
> **Must not duplicate:** blend formulas and test vectors ([`05`](./05-Compositing-and-Rendering.md) §14 — consumed here), the PSD corpus and composite-comparison test ([`07`](./07-File-Formats.md) §13 — built on here), budgets and benchmark definitions ([`08`](./08-Performance-and-Tech-Decisions.md) Part B), tool choices ([`08`](./08-Performance-and-Tech-Decisions.md) **ADR-018**), feature lists ([`01`](./01-Feature-Inventory-and-Prioritization.md)).
> **Last updated:** 2026-08-06

Inferences not supported by a sibling doc or the research corpus are marked `[INFERRED]`; claims a source marks unverified are carried forward as `[UNVERIFIED]`.

---

## 1. Testing philosophy

### 1.1 What is actually hard to test here

A CRUD app's defects are *state* defects — wrong record, wrong branch, button did not fire. They are discrete and a boolean assertion catches them. A raster editor's defects are *numerical* and *compositional*, and they break the standard playbook four ways:

1. **They are continuous, not discrete.** A blend mode wrong by one 8-bit level is not "broken" — it is wrong in a way no `toBe()` expresses, invisible on one layer, and it becomes a 91-level error over a 40-layer Soft Light stack ([`05` §13.1](./05-Compositing-and-Rendering.md)). Every assertion carries a tolerance, and *choosing the tolerance is the engineering*.
2. **The answer often lives in a third-party binary.** "Correct" for Multiply is `Cb·Cs`; "correct" for Photoshop's Vivid Light at exactly 100% fill is an Adobe bug marked Won't Fix since PS 7.0 ([`05` OQ-05-03](./05-Compositing-and-Rendering.md)). We cannot derive that — only measure and encode it.
3. **The same computation runs in four places** — Rust CPU, WGSL, GLSL ES 3.00, and (Phases 1–3) TypeScript around `ag-psd`. Testing one tests a quarter of the product.
4. **Correctness and performance are the same defect class.** Compositing at 1:1 while displaying at 12% is pixel-perfect and unusable ([`08` B.6 #1](./08-Performance-and-Tech-Decisions.md)).

Meanwhile a web pyramid optimises for the part of Psyclone **least likely to be wrong and cheapest to fix when it is**. A misaligned panel is a five-minute fix found by looking at the screen; a Color Dodge guard-ordering bug is a two-day fix found only by a test vector, and it silently corrupts every document a user saves until it is found.

### 1.2 Why the standard pyramid is the wrong shape

```
   standard web app                  Psyclone
        /\                              /\
       /E2E\  ~5%                      /E2E\  ~2%   ← no pixel assertions, ever
      /------\                        /------\
     /  comp  \ ~15%                 / comp   \ ~8% ← the canvas is not the DOM
    /----------\                    /----------\
   /    unit    \ ~80%             / conformance \ ~25%  ← NEW TIER, and the largest
  /______________\                /   + golden    \        source of caught defects
                                 /-----------------\
                                /  property-based   \ ~15%
                               /---------------------\
                              /    pure-logic unit    \ ~35%
                             /_________________________\
                              ═══ perf gate beside all of it ═══
```

The shape changes for one reason: **there is a tier in the middle that a web app does not have** — comparison against a reference implementation over a corpus. Here it is nearly free ([`07` §13.3](./07-File-Formats.md): every PSD ships Photoshop's own render inside it) and it catches the class where every unit is individually correct and the composition is wrong. That class dominates.

E2E shrinks because **the canvas is one DOM node.** Playwright can prove a `<canvas>` exists and a click reached it. It cannot prove the pixels are right, and screenshotting through the browser to try builds a slow, flaky, badly-instrumented golden-image test on a runner never designed to be one. §9 makes that a hard rule.

### 1.3 The three properties that matter, and the machinery each needs

| Property | Question | Machinery | Fails how |
|---|---|---|---|
| **Numerical correctness** | Does `B(Cb,Cs)` equal the specification in **every** implementation? | §4's four-oracle runner over [`05` §14](./05-Compositing-and-Rendering.md)'s JSON; §3's property tests | Deterministically, on a scalar, with a named vector |
| **Fidelity vs the reference** | Does our render of *this real file* match Photoshop's? | §6's corpus + [`07` §13.3](./07-File-Formats.md)'s composite comparison; §5's goldens | Statistically, on ΔE2000 percentiles, with a triptych |
| **No perf regression** | Is this commit slower *by more than the runner's noise*? | §10's rolling-baseline gate over [`08` B.5](./08-Performance-and-Tech-Decisions.md)'s 14 benchmarks + B.4.6's zero-variance counters | Statistically, on a repeated breach |

Three failure shapes need three machineries. Conflating them is how a project ends up with a suite that is 90% assertions about button labels and 0% assertions about the product.

---

## 2. The test pyramid, shaped for this project

```mermaid
graph BT
    L1["<b>1 · Pure-logic unit</b> — Rust #91;cfg#40;test#41; + Vitest"]
    L2["<b>2 · Property-based</b> — proptest over INV-nn, COW, history"]
    L3["<b>3 · Numerical conformance</b> — 4 oracles × 05 §14 vectors"]
    L4["<b>4 · Golden image</b> — software rasterizer, ΔE2000"]
    L5["<b>5 · PSD corpus</b> — 07 §13.3 composite comparison"]
    L6["<b>6 · Cross-boundary</b> — Rust ↔ WASM ↔ TS, 03 §6"]
    L7["<b>7 · E2E</b> — Playwright + Electron, no pixels"]
    L9["<b>8 · Manual / exploratory</b> — humans, real hardware, real files"]
    L8["<b>Perf gate</b> — criterion + 08 B.5, rolling baseline"]
    L1 --> L2 --> L3 --> L4 --> L5 --> L6 --> L7 --> L9
    L8 -.->|"runs beside every layer"| L5
    style L3 fill:#1f2937,color:#fff
    style L5 fill:#1f2937,color:#fff
    style L8 fill:#374151,color:#fff
```

Counts are Phase-4 steady-state targets, `[INFERRED]` planning figures.

| # | Layer | Covers | Tooling (ADR-018 unless noted) | How many | Budget | Runs when |
|---|---|---|---|---|---|---|
| 1 | **Unit (Rust)** | Blend kernels, tile index math, `DocRect`, descriptor codec, history, LRU accounting, colour transforms | `cargo test` via `cargo-nextest` (addition); `insta` snapshots | ~1 400 | **< 90 s** | pre-commit (changed), PR |
| 1 | **Unit (TS)** | Zustand stores, options-bar schema, coordinate transforms, dock layout tree, shortcut dispatch | Vitest | ~600 | **< 45 s** | pre-commit, PR |
| 2 | **Property-based** | `INV-01..37`, COW non-aliasing, `undo∘do = id`, tile-size invariance, alpha range, idempotence | `proptest` | ~40 props × 512 cases | **< 180 s** | PR (short), nightly (8 192) |
| 3 | **Conformance** | [`05` §14](./05-Compositing-and-Rendering.md) vectors × {Rust CPU, WGSL, GLSL, table} | Custom runner (§4); headless GPU via lavapipe/SwiftShader | 4 × ~2 100 asserts | **< 120 s** | PR, blocking |
| 4 | **Golden image** | Groups, clipping, knockout, blend-if, masks, effects, mip levels, context-loss recovery | Custom harness (ADR-018) on a software rasterizer | ~350 cases | **< 6 min** | PR, blocking |
| 5 | **PSD corpus** | [`07` §13](./07-File-Formats.md): composite comparison, round-trip, preservation, descriptor coverage | `tools/psd-corpus` + testkit | 40 fast / 200+ full | **< 4 / 45 min** | fast: PR · full: nightly + release |
| 6 | **Cross-boundary** | [`03` §6](./03-Architecture-Overview.md): batching, change feed, leases, memory epoch, errors, protocol version | Vitest + a real `psyclone-wasm` build | ~180 | **< 150 s** | PR, blocking |
| 7 | **E2E UI** | Open, paint, save, reopen, undo, tabs, crash recovery | Playwright `_electron` | **≤ 40** | **< 12 min** | main + release |
| 8 | **Performance** | [`08` B.5](./08-Performance-and-Tech-Decisions.md)'s 14 benchmarks + B.4.6's three gates | `criterion`, `tools/perf-report` | 14 benches | **< 35 min** | merge-to-main (gate), nightly (trend) |
| 9 | **Manual** | Brush feel, stylus, calibrated colour, HiDPI, 20 real client PSDs | Human + §11 checklist | 1 checklist | ~3 h | pre-release, phase exit |

**Aggregate PR budget: ≤ 18 min wall clock**, parallelised across [`03` §13.2](./03-Architecture-Overview.md)'s matrix. Anything pushing past 20 min moves to nightly — a PR gate people learn to ignore is worse than no gate. **Pre-commit stays tiny**: `fmt`, `clippy` on changed crates, `eslint`, unit tests for changed packages. Target **< 25 s**.

---

## 3. Rust core testing

### 3.1 Unit tests: inline vs `tests/`

- **`#[cfg(test)] mod tests` inline** when the test needs private state — LRU eviction order, `TileState` transitions, parser cursor positions, `Arc::strong_count`. These may know internals and are expected to change with them.
- **`crates/<crate>/tests/*.rs`** when the test exercises the crate as an embedder does, through the public API only. These are the crate's contract: breaking one is a **semver-relevant** change even inside the workspace, and the PR must say so.

Conventions: one `mod tests` per file, at the bottom; names read `<subject>_<condition>_<expectation>` (`write_after_snapshot_clones_payload`); every hand-built `Document` ends with `doc.assert_valid()` ([`04` §10.1](./04-Document-Model.md) makes this contractual and it is free); `insta` for structural expectations — render IR, descriptor AST, `ChangeNotification` — reviewed via `cargo insta review`; **no test reads the network, the wall clock, or `/tmp` outside `tempfile`** (§12.4).

### 3.2 Property-based testing with `proptest`

ADR-018 picks `proptest` because "COW refcount invariants are exactly what property testing is for." That undersells it: property tests are the only economical way to cover a state space of size `commands^length`.

| # | Property | Defends |
|---|---|---|
| P-1 | After `snapshot()`, a write is invisible through the snapshot **and** the two `Arc`s no longer alias | Spine C5, [`04` §5.3](./04-Document-Model.md), ADR-006 |
| P-2 | `validateDocument()` reports zero `error` violations after **any** command sequence | `INV-01..37`, [`04` §10](./04-Document-Model.md) — the highest-value property here |
| P-3 | `undo ∘ do = identity` on the document fingerprint (revision excluded), for every command type | ADR-007, [`08` P15](./08-Performance-and-Tech-Decisions.md) |
| P-4 | A full composite is invariant under `tileSize` ∈ {64, 128, 256, 512} | Spine A1 rules 1–3 |
| P-5 | Compositing a dirty region in one pass equals compositing any partition of it | [`05` §8.3](./05-Compositing-and-Rendering.md) — catches a filter reading outside its declared footprint |
| P-6 | `Darken(x,x) = Lighten(x,x) = Normal(x,x) = x`; `Difference(x,x) = Subtract(x,x) = 0` | [`05` §2](./05-Compositing-and-Rendering.md) — cheap, catches sign and operand-order slips instantly |
| P-7 | `α ∈ [0,1]` and every channel ∈ `[0,1]` after any blend at any alpha pair; `αb = αs = 0` → exactly `(0,0,0,0)` with no division | `INV-C2`, `INV-C3`, [`05` §13.4](./05-Compositing-and-Rendering.md) |
| P-8 | `Lum()` of the non-separable results is exact per `INV-C5` | [`05` §14.4](./05-Compositing-and-Rendering.md) — the `ClipColor` `x > 1` branch is where this breaks |
| P-9 | Flattening a non-pass-through group and compositing the flat result equals compositing it in place | [`05` §4.3](./05-Compositing-and-Rendering.md) — if this fails, group caching is unsound |
| P-10 | `.psy` write → read is the identity on the fingerprint | [`04` §9.5](./04-Document-Model.md) |
| P-11 | Every `HistoryEntry`'s byte accounting equals actual retained-unique bytes | [`03` §9.4](./03-Architecture-Overview.md), `INV-28` |
| P-12 | The dissolve threshold is a pure function of `(x,y,seed)` and never returns `t ≥ 1.0` | [`05` §2.7](./05-Compositing-and-Rendering.md) |

**Three of them, for real.**

```rust
// crates/psyclone-core/tests/prop_tiles.rs
use std::sync::Arc;
use proptest::prelude::*;
use psyclone_core::{color::*, tiles::{TileCoord, TileStore, TileStoreSpec}};

fn arb_coord(m: i32) -> impl Strategy<Value = TileCoord> {
    (-m..=m, -m..=m).prop_map(|(x, y)| TileCoord { x, y })
}
/// Spine A1 rule 3: the permitted set is exactly {64,128,256,512}. Generating
/// anything else would test a configuration the product forbids.
fn arb_store_spec() -> impl Strategy<Value = TileStoreSpec> {
    (prop::sample::select(vec![64u16, 128, 256, 512]),
     prop::sample::select(vec![ColorDepth::U8, ColorDepth::U16, ColorDepth::F32]))
        .prop_map(|(tile_size, depth)| TileStoreSpec {
            tile_size, depth, channels: ChannelCount::RGBA, ..Default::default() })
}

proptest! {
    #![proptest_config(ProptestConfig {
        cases: 512,                             // 8192 in the nightly deep run
        max_shrink_iters: 8192,
        failure_persistence: Some(Box::new(
            proptest::test_runner::FileFailurePersistence::WithSource("regressions"))),
        ..ProptestConfig::default()
    })]
    /// P-1 — COW never aliases after a write. Value equality alone is not enough:
    /// a store that deep-copies every tile on every write also passes it, while
    /// destroying the O(1) duplication ADR-006 exists to provide. So we assert
    /// pointer *dis*identity too.
    #[test]
    fn cow_write_never_aliases_a_snapshot(
        spec   in arb_store_spec(),
        writes in prop::collection::vec((arb_coord(8), any::<u8>()), 1..24),
    ) {
        let mut store = TileStore::new(spec);
        for (c, v) in &writes { store.write(*c).expect("write").fill(*v); }
        let snap = store.snapshot();                 // 04 §5.3 — index clone + refcount bump
        let captured: Vec<(TileCoord, Arc<_>)> =
            snap.tiles.iter().map(|(c, d)| (*c, Arc::clone(d))).collect();
        let before: Vec<Vec<u8>> = captured.iter().map(|(_, d)| d.bytes.clone()).collect();

        for (c, _) in &captured { store.write(*c).expect("write").fill(0xA5); }

        for ((coord, snap_arc), was) in captured.iter().zip(&before) {
            prop_assert_eq!(&snap_arc.bytes, was,
                "snapshot payload mutated through COW at {:?}", coord);
            let live = store.peek(*coord).expect("tile vanished after write");
            prop_assert!(!Arc::ptr_eq(live, snap_arc),
                "store and snapshot still share an allocation at {:?} \
                 (Arc::make_mut did not fire)", coord);
        }
    }
}
```

```rust
// crates/psyclone-core/tests/prop_commands.rs
//
// A command *sketch* — AddLayer / RemoveLayer / Reorder / SetBlend / SetClipping /
// GroupLayers / Undo / Redo, all addressing layers by *index*, never by LayerId.
// Ids are resolved against the live document at apply time, so generation stays
// stateless — which is what makes shrinking produce a minimal, readable
// counter-example — while the sequences still reference layers that exist.
proptest! {
    /// P-2 — invariants hold after any command sequence.
    ///
    /// Note what is NOT asserted: that every sketch applies. A sketch naming a
    /// layer index past the end, or nesting a group inside itself, is expected to
    /// be *rejected* — and a rejection must leave the document untouched
    /// (03 §6.3: "never returns a partially-applied batch"), which is itself
    /// part of the property.
    #[test]
    fn invariants_hold_after_any_command_sequence(
        seed     in arb_seed_document(),
        sketches in prop::collection::vec(arb_sketch(), 0..40),
    ) {
        let mut doc = seed;
        prop_assert!(doc.validate(&ValidateOptions::deep()).is_empty());
        let mut history = HistoryLog::new(HistoryBudget::for_test());
        for sketch in sketches {
            let Some(cmd) = resolve(&sketch, &doc) else { continue };
            let before = doc.fingerprint();
            match apply_batch(&mut doc, &mut history, CommandBatch::atomic(vec![cmd])) {
                Ok(_) => {}
                Err(e) => {
                    prop_assert!(e.is_rejection(), "non-rejection error {e:?} for {sketch:?}");
                    prop_assert_eq!(doc.fingerprint(), before,
                        "a rejected batch mutated the document ({sketch:?})");
                }
            }
            let errs: Vec<_> = doc.validate(&ValidateOptions::deep())
                .into_iter().filter(|v| v.severity == Severity::Error).collect();
            prop_assert!(errs.is_empty(), "after {sketch:?}: {errs:#?}");
        }
    }
}
```

```rust
// crates/psyclone-core/tests/prop_history.rs
proptest! {
    /// P-3 — undo ∘ do = identity, for every command type.
    ///
    /// `fingerprint()` is a structural hash of the layer tree plus a content hash
    /// of every present tile. It deliberately EXCLUDES `Document::revision`,
    /// because a revision bump is the correct observable effect of do-then-undo
    /// (03 §6.3); asserting on it would assert the wrong thing.
    #[test]
    fn undo_after_do_restores_the_document_exactly(
        seed in arb_seed_document(), sketch in arb_sketch(),
    ) {
        let mut doc = seed;
        let Some(cmd) = resolve(&sketch, &doc) else { return Ok(()); };
        let (fp_before, resident_before) = (doc.fingerprint(), doc.resident_tile_bytes());
        let mut history = HistoryLog::new(HistoryBudget::for_test());
        let ack = apply_batch(&mut doc, &mut history, CommandBatch::atomic(vec![cmd]))
            .expect("a resolved sketch must apply");
        prop_assume!(ack.entry_id.is_some());       // HistoryIntent::None ops are out of scope
        apply_batch(&mut doc, &mut history, CommandBatch::atomic(vec![Command::Undo]))
            .expect("undo of a just-applied entry must succeed");

        prop_assert_eq!(doc.fingerprint(), fp_before, "undo did not restore ({sketch:?})");
        // ADR-007: undo is O(touched tiles) via shared Arcs. If undo *increased*
        // resident bytes, something materialised a tile that should have stayed
        // shared or Absent — a real memory bug a correctness-only assert misses.
        prop_assert!(doc.resident_tile_bytes() <= resident_before,
            "undo grew the resident set: {} -> {}", resident_before, doc.resident_tile_bytes());
    }
}
```

**Discipline.** Failures persist to `tests/regressions/*.txt` and those files are **committed** — a shrunk counter-example is a permanently valuable regression test that cost nothing, and deleting one to green a build is forbidden. 512 cases per property on PRs, 8 192 nightly via `PROPTEST_CASES`. Any property over 4 s at 512 cases is testing too much; split it.

### 3.3 Fuzzing the PSD parser with `cargo-fuzz`

**Why a file parser is the highest-value fuzz target we will ever have.** Everything else in the core is fed by our own code. The PSD reader is fed by **attacker-controlled bytes** — a client's file, an email attachment, a forum download. [`07` §7.6](./07-File-Formats.md) names the concrete attack: a layer declaring 200 000 × 200 000 bounds inside a 1000×1000 document, an allocation bomb if bounds are trusted (`INV-27` exists for this). A fuzzer finds these in hours; review finds them in years.

| Target | Entry point | Defends |
|---|---|---|
| `fuzz_psd_header` | header + colour-mode data + resources | Length-prefix arithmetic, `INV-27` bounds rejection |
| `fuzz_psd_layer_records` | layer & mask section | Deepest length-prefix nesting; `lsct` sentinel balance (`INV-08`) |
| `fuzz_descriptor` | [`07` §4](./07-File-Formats.md)'s descriptor AST | Key-or-classID encoding, OSType dispatch, recursion depth |
| `fuzz_engine_data` | text-layer blob | The least-specified structure in the format ([`07` §5.2](./07-File-Formats.md)) |
| `fuzz_psy_reader` | `.psy` ZIP64 + manifest | Our own format — a corrupted autosave must not crash the app |
| `fuzz_roundtrip` | read → write → read, differential | Writer bugs the reader tolerates; the direct defence against `ag-psd` issue #250 ([`07` §13.4](./07-File-Formats.md)) |

**Corpus seeding.** A fuzzer from `/dev/urandom` spends its first million executions rediscovering `8BPS`. Seed it: (a) every public-corpus file truncated at each section boundary, via `tools/psd-corpus seed-fuzz` because the parser reports section offsets; (b) `ag-psd` and `psd-tools` fixtures ([`07` §13.1](./07-File-Formats.md) — MIT, already minimal); (c) [`07` §13.2 category 16](./07-File-Formats.md)'s malformed set verbatim; (d) `cargo fuzz cmin` after every corpus change. The minimised corpus is committed under `fuzz/corpus/<target>/`, capped at **8 MB per target**; overflow goes to the §12 fetch cache.

**CI.** *Per PR:* 60 s per target against the committed corpus — a smoke test for crashes this change introduced (~6 min total, parallel). *Nightly:* 30 min per target with `-Zsanitizer=address` on the nightly toolchain (PR runs use the pinned stable so the MSRV pin is not compromised); coverage-increasing inputs are `tmin`-minimised and opened as a PR, so corpus growth is reviewed. **Any crash** yields a minimised reproducer committed as a failing test in `crates/psyclone-psd/tests/regressions/` *before* the fix lands; that reproducer is the fix's acceptance criterion. **Explicit non-goal:** we do not fuzz the compositor — its inputs are our own validated structures, and if `validateDocument()` is ever bypassed on an import path, that is the bug and P-2 catches it.

### 3.4 `miri`, and the policy on `unsafe`

> **`unsafe` is forbidden in `psyclone-core` except in four named places, each carrying a `// SAFETY:` comment with the invariant and a proof sketch, plus a `miri`-clean test.**

The four: (1) SIMD intrinsics where the `wide` crate ([`05` §11.2](./05-Compositing-and-Rendering.md)) does not reach — with a benchmark showing the gap; (2) zero-copy reinterpretation of tile payloads between `&[u8]` and `&[f32]`/`&[u16]`, via `bytemuck`'s checked casts only — a raw `transmute` is a review block; (3) the `wasm-bindgen`/`napi-rs` shims, which live in `psyclone-wasm`/`psyclone-napi`, never in the core; (4) the native `mmap` scratch path behind `cfg(not(target_arch = "wasm32"))`.

`#![forbid(unsafe_code)]` sits at the top of `psyclone-core/src/lib.rs` with `#[allow(unsafe_code)]` on those four modules and nowhere else. `clippy` runs `-D warnings` (already in `pnpm lint:rust`) plus `-W clippy::undocumented_unsafe_blocks`.

**`miri` runs nightly**, not per-PR: 10–50× slower, and it supports neither SIMD intrinsics nor FFI. What it covers well is what matters most — aliasing and provenance in the tile store. `cargo +nightly miri test -p psyclone-core --lib -- tiles history document` catches exactly the bug (a `&mut` aliasing a live `&` through an `Arc::get_mut` fast path) that otherwise appears as a corrupt tile on one platform at one optimisation level. Modules that cannot run under `miri` are `#[cfg_attr(miri, ignore)]` with a reason, and **the ignored count is reported in CI** so it cannot quietly grow.

### 3.5 `criterion`, and how it feeds the performance gates

`criterion` (ADR-018) lives in `crates/psyclone-bench` and covers the *micro* level — one blend kernel over one tile, one COW clone, one descriptor decode, one mip build, one eviction. It is not [`08` B.5](./08-Performance-and-Tech-Decisions.md)'s scenario suite, and conflating them is a mistake:

| | `criterion` micro | [`08` B.5](./08-Performance-and-Tech-Decisions.md) scenario |
|---|---|---|
| Measures | One function, ns–µs | One user operation, ms |
| Noise | Low; criterion's resampling handles it | High; needs §10's machinery |
| Answers | "Did this kernel get slower?" | "Did the app get slower?" |
| Gate | Advisory trend; fails only above 25% | Blocking, per [`08` B.4.6](./08-Performance-and-Tech-Decisions.md) |

Both feed one store: `tools/perf-report` normalises criterion's JSON into the same `bench/history.ndjson` schema (§10.4), so a micro-regression can be correlated with the macro-regression it caused. Benches `black_box` every input, never allocate inside the measured closure unless allocation is the subject, and each names the [`08` B.1](./08-Performance-and-Tech-Decisions.md) budget it contributes to — a red micro-bench should point at a user-visible budget, not a number in a vacuum.

---

## 4. Numerical conformance — the core correctness machinery

**This is the most important section here.** Everything else finds bugs; this prevents a class of them from existing.

### 4.1 The four-oracle principle

[`05` §14](./05-Compositing-and-Rendering.md) ships a complete, independently-generated vector set at `crates/psyclone-core/tests/data/blend-vectors.json`. The naive use is to assert the Rust CPU compositor against the table. **That tests one of four implementations.**

| Oracle | Implementation | Runs on |
|---|---|---|
| `RustCpu` | `psyclone_core::compositor::cpu` — [`05` §11](./05-Compositing-and-Rendering.md), the declared reference path, "never allowed to rot" | Native + WASM |
| `Wgsl` | The WGSL composite kernel, [`05` §10.2](./05-Compositing-and-Rendering.md) | Headless WebGPU |
| `Glsl` | The `naga`-generated GLSL ES 3.00 kernel + any ADR-019 hand override | Headless WebGL2 |
| `Table` | The JSON itself | Data |

**The runner asserts the full agreement matrix, not four independent comparisons against the table.** Not pedantry: per-implementation tolerances admit `Wgsl = +0.9·TOL` and `Glsl = −0.9·TOL` — both "pass" while differing from each other by `1.8·TOL`, a visible seam the moment a driver blocklist update moves a user between backends. The cross-implementation bound is the one that maps to a user-visible defect.

This **extends** ADR-018 rule (1) rather than contradicting it. ADR-018 says blend correctness is tested in Rust against the reference formulas, not through the UI; a headless compute dispatch with a buffer readback is not "through the UI" — it is a unit test that happens to use a GPU. The golden tier (§5) remains the regression net ADR-018 describes.

### 4.2 The runner

```rust
// crates/psyclone-testkit/src/conformance/mod.rs

/// One implementation of the 05 §2 specification, addressable uniformly.
pub trait BlendOracle: Send {
    fn name(&self) -> &'static str;
    /// True when this oracle materialises through an f16 target, which selects
    /// the TOL_ABS row (05 §11.3 rule 1).
    fn quantizes_f16(&self) -> bool;
    fn separable(&self, mode: BlendMode, pairs: &[(f32, f32)]) -> Vec<f32>;
    fn non_separable(&self, mode: BlendMode, triples: &[(Rgb, Rgb)]) -> Vec<Rgb>;
    fn alpha_composite(&self, cases: &[AlphaCase]) -> Vec<CompositeOut>;
    /// 05 §14.6 `dissolve.lowbias32` — verified before any pixel is composited.
    fn dissolve_hash(&self, inputs: &[(i32, i32, u32)]) -> Vec<u32>;
}

pub struct RustCpuOracle;
pub struct WgslOracle { device: GpuDevice }   // wgpu/Dawn; software adapter in CI
pub struct GlslOracle { ctx: GlEs3Context }   // ANGLE → SwiftShader in CI
pub struct TableOracle { vectors: BlendVectors }

/// The tolerance for a given (mode, oracle-pair). Classification lives in ONE
/// place so it cannot drift between the compositor and the test.
fn tolerance(mode: BlendMode, a: &dyn BlendOracle, b: &dyn BlendOracle) -> Tolerance {
    match (a.name(), b.name()) {
        ("Table", _) | (_, "Table") => Tolerance::Abs(EPS_TABLE),   // 5e-7, §4.3 regime R-A
        _ => Tolerance::Abs(match mode.op_class() {                 // 05 §11.3 TOL_ABS
            OpClass::Arithmetic     => 1.220_703_1e-4,              // 2^-13
            OpClass::Division       => 2.441_406_2e-4,              // 2^-12
            OpClass::Transcendental => 4.882_812_5e-4,              // 2^-11
        }),
    }
}

pub fn run_matrix(oracles: &[Box<dyn BlendOracle>], v: &BlendVectors) -> Report {
    let mut report = Report::default();
    for mode in BlendMode::ALL_28 {
        let results: Vec<Vec<f32>> = oracles.iter()
            .map(|o| o.separable(mode, &v.separable.pairs)).collect();
        for (i, j) in unordered_pairs(oracles.len()) {              // the FULL matrix
            let tol = tolerance(mode, &*oracles[i], &*oracles[j]);
            for (k, (&x, &y)) in results[i].iter().zip(&results[j]).enumerate() {
                report.assert_close(Site { mode, pair: v.separable.pairs[k],
                    a: oracles[i].name(), b: oracles[j].name() }, x, y, tol);
            }
        }
    }
    report
}

// crates/psyclone-core/tests/conformance_blend.rs
#[test]
fn blend_modes_agree_across_all_implementations() {
    let vectors = BlendVectors::load(include_str!("data/blend-vectors.json")).unwrap();
    let mut oracles: Vec<Box<dyn BlendOracle>> =
        vec![Box::new(TableOracle::new(vectors.clone())), Box::new(RustCpuOracle)];
    // GPU oracles are conditional, and their ABSENCE IS REPORTED, never silent.
    match GpuHarness::acquire() {
        Ok(h) => { oracles.push(Box::new(WgslOracle::new(h.wgpu_device())));
                   oracles.push(Box::new(GlslOracle::new(h.gles3_context()))); }
        Err(e) if std::env::var("PSY_REQUIRE_GPU").is_ok() =>
            panic!("PSY_REQUIRE_GPU set but no adapter: {e}"),      // every CI job sets this
        Err(e) => eprintln!("SKIP gpu oracles (local dev only): {e}"),
    }
    let report = run_matrix(&oracles, &vectors);
    report.write_artifact("target/conformance/blend-matrix.json");
    assert!(report.failures.is_empty(), "{}", report.render_failures());
}
```

**`PSY_REQUIRE_GPU` is set in every CI job.** A suite that silently degrades to two oracles reports green while testing half the product.

### 4.3 The tolerance policy — what must be bit-exact and what may not be

Three regimes; sibling docs each define one, and this is the reconciliation.

| Regime | Comparison | Metric | Source | Bit-exact? |
|---|---|---|---|---|
| **R-A — specification** | `RustCpu` vs `Table` | `abs(a−b) ≤ 5×10⁻⁷` (the JSON carries six decimals) | [`05` §14](./05-Compositing-and-Rendering.md) | **Effectively yes** — both are f32 evaluations of one closed form on identical inputs |
| **R-B — cross-implementation** | any GPU oracle vs any other | `TOL_ABS` by op class: `2⁻¹³` / `2⁻¹²` / `2⁻¹¹` | [`05` §11.3](./05-Compositing-and-Rendering.md) | **No, and it must not be promised** |
| **R-C — whole-composite fidelity** | our render vs Photoshop's stored composite | ΔE2000 mean / P99.9 / max, alpha separately | [`07` §13.3.2](./07-File-Formats.md) | **No** — perceptual, tiered Exact / Close / Coverage-only |

**Stated plainly.**

- **Must be bit-exact — the dissolve hash.** `lowbias32` is integer arithmetic with wrapping multiplies; there is no float and no excuse. [`05` §14.6](./05-Compositing-and-Rendering.md)'s five `lowbias32` pairs and four `threshold` rows are `assert_eq!` on `u32`, in all three languages, **before any pixel is composited**. A mismatch is a porting error, not a precision issue.
- **Must be bit-exact — integer and boolean outputs.** Darker/Lighter Color's `Lum()` comparison winner, Hard Mix's threshold decision, `INV-C2`'s `(0,0,0,0)`, blend-key round-tripping, and the final quantized output level per [`05` §11.3 rule 3](./05-Compositing-and-Rendering.md) (identical except inside a rounding tie band, where a 1-level difference is allowed on ≤ 0.05% of a tile; ≥ 2 levels anywhere is a failure, not a tolerance).
- **Cannot be bit-exact, and promising it is a lie.** Anything through `sqrt`, `pow`, division, or FMA contraction across CPU and GPU. [`05` §11.3](./05-Compositing-and-Rendering.md) is explicit: WGSL and GLSL ES specify only ULP tolerances for transcendentals, and neither gives a portable way to forbid contraction (`precise` is GLSL ES 3.20+, not 3.00; WGSL has no equivalent). We assert a **provably-bounded** difference instead, made tight by the f16 mirroring in [`05` §11.3 rule 1](./05-Compositing-and-Rendering.md).
- **One definition site.** `psyclone_core::precision::TOL_ABS` is imported by both the compositor's debug assertions and the runner. A tolerance defined twice will diverge.
- **Tighten-only.** As with [`07` §13.3.2](./07-File-Formats.md)'s per-file thresholds, loosening requires an explicit commit stating why — so a fidelity regression appears in review rather than being absorbed.

**The discriminating asserts get named tests with the wrong answers in the message.** [`05` §14.1](./05-Compositing-and-Rendering.md) bolds five cells that separate correct implementations from plausible ones — `ColorDodge(0,1)=0`, `ColorBurn(1,0)=1`, `HardMix(0,1)=1`, `HardMix(0.5,0.5)=1`, `Divide(0,0)=0` — plus [`05` §14.3](./05-Compositing-and-Rendering.md)'s four Soft Light rows and `SoftLight(0.25,1.0)=0.5`:

```rust
#[test]
fn color_dodge_uses_w3c_guard_ordering() {
    let got = RustCpuOracle.separable(BlendMode::ColorDodge, &[(0.0, 1.0)])[0];
    assert!((got - 0.0).abs() < EPS_TABLE,
        "ColorDodge(Cb=0, Cs=1) = {got}, expected 0.0 (W3C: backdrop guard first). \
         Got 1.0? You have PDF-2008 guard ordering — swap the guard branches (05 §2.3). \
         Got NaN? You are dividing by (1-Cs) without the guard.");
}
```

A message that names the likely cause turns a two-hour session into a two-minute fix. Every discriminating assert carries one.

### 4.4 Dissolve and the other stochastic modes

[`05` §2.7](./05-Compositing-and-Rendering.md) already removed the randomness that matters: the threshold is a **pure function of the document-space integer coordinate and a per-layer seed** — never a per-frame RNG, never screen coordinates. So we test determinism properties, not a pattern.

| Test | Assertion | Catches |
|---|---|---|
| `dissolve_hash_matches_table` | `lowbias32(n)` and the four `threshold` rows, `u32`-exact, in Rust + WGSL + GLSL | A porting error, before it reaches pixels |
| `dissolve_is_invariant_under_pan` | Composite, pan by a non-tile-multiple offset, composite again — overlapping pixels identical | Hashing screen coordinates (the pattern would crawl) |
| `dissolve_is_invariant_under_redraw` | 20 composites of one region, all identical | A per-frame RNG (the pattern would boil) |
| `dissolve_is_invariant_under_zoom_at_L0` | Zoom 100 / 200 / 400% — level-0 evaluation identical | Screen-space seeding; `L ≥ 1` is *expected* to differ per the mip rule and is asserted separately |
| `dissolve_seed_is_never_zero` | Property over layer creation and `.psy` round-trip: `seed ∈ [1, 2³²−1]` | `lowbias32(0) = 0` making the origin always opaque |
| `dissolve_expectation_at_high_mip` | At `L ≥ 3`, the composite equals Normal with the true fractional alpha, within `TOL_ABS` | The documented approximation drifting |

For the corpus, [`07` §13.3.1 gate 2](./07-File-Formats.md) governs: excluded, or run with opacity forced to 100%. We do not try to match Photoshop's pattern — [`05` §2.7](./05-Compositing-and-Rendering.md) records that Photoshop's own does not survive a save/reopen, so there is nothing stable to match. **The same shape applies to every future stochastic feature** (noise, halftone dithering, brush scatter): seed from a documented pure function of stable inputs; assert determinism and distribution; never assert the sample.

### 4.5 A worked example, end to end

**The bug:** Soft Light implemented with the `sqrt` variant instead of the W3C/PDF cubic — [`05` §14.3](./05-Compositing-and-Rendering.md)'s "single most commonly mis-implemented mode", and invisible on most images.

1. **The vector already exists.** `softLightVariants.cases[0]`: `{"Cb":0.05,"Cs":0.75,"w3c":0.111,"sqrt":0.136803,"pegtop":0.07375,"illusions":0.120236}`.
2. **The runner calls every oracle with it** and asserts two things — that it *matches* W3C within the transcendental tolerance, and that it *does not match* any distinguishable lookalike:

```rust
for case in &v.soft_light_variants.cases { for o in &oracles {
    let got = o.separable(BlendMode::SoftLight, &[(case.cb, case.cs)])[0];
    assert_close(got, case.w3c, TOL_ABS.transcendental,
        "{}: SoftLight({},{})", o.name(), case.cb, case.cs);
    // The assertion that actually catches it: the match alone would pass a variant
    // whose error happened to fall under tolerance at this one point.
    for (variant, expected) in case.lookalikes() {
        if (expected - case.w3c).abs() <= TOL_ABS.transcendental { continue; }
        assert!((got - expected).abs() > TOL_ABS.transcendental,
            "{} implements the {variant} Soft Light variant, not W3C: SoftLight({},{}) \
             = {got}, {variant} gives {expected}, W3C gives {}. See 05 §2.2 — use the \
             cubic D(x), not sqrt.", o.name(), case.cb, case.cs, case.w3c);
    }
}}
```

3. **The failure names the cause:** `Wgsl implements the sqrt Soft Light variant, not W3C: SoftLight(0.05,0.75) = 0.136803 … See 05 §2.2`.
4. **The blast radius is bounded and reported.** The same run's matrix shows `RustCpu ↔ Wgsl` disagreeing at 47 of 2 100 sites, all Soft Light. That one fact says the CPU path is fine and the shader is wrong — a different fix from "Soft Light is broken everywhere."
5. **The golden tier confirms the visible effect** (`blend/sLit--op100-fill100--8bit`, mean ΔE 3.1, triptych attached). It did not *find* the bug; a vector did, in 40 ms, with a scalar.
6. **The fix lands with no new test**, because the test already existed. That is the point of a suite built from a specification rather than from observed behaviour.

---

## 5. Golden-image testing

### 5.1 What a golden is, and how cases are laid out

A **golden image** is a PNG of a *composite scenario* — a small document built to exercise one compositing behaviour — plus a `case.toml` that fully determines its production and a `meta.json` recording the environment that produced it. Goldens cover what vectors cannot: *interaction*. Blend-if over a clipped run over a knockout group inside a pass-through group has no closed form to assert; it has a picture.

```
tests/golden/
├── cases/{blend,groups,clipping,masks,effects,mip,aa,recovery,psd}/
│      └── <subject>--<variant>--<depth>.{case.toml,expect.png,meta.json}
├── baseline/        ← the ONLY place a blessed image may live
├── artifacts/       ← gitignored; triptychs on failure
└── HARNESS.md       ← records the pinned rasterizer image digests
```

**Naming:** `<subject>--<variant>--<depth>`, `--` between fields, `-` inside one. Blend subjects use the PSD 4CC with trailing spaces stripped (`mul`, `div`, `sLit`), per Spine §6. Depth (`8bit`/`16bit`/`32bit`) is mandatory because **A6 makes the render target depth-dependent** — the same scenario at 8- and 16-bit exercises different code.

```toml
[case]
id = "clipping/chain3-over-colorburn--clbl-off--8bit"
size = { width = 256, height = 256 }; depth = "u8"; space = "sRGB"
blend_gamma = "document"       # ADR-009 / A2; "1.00" for the linear permutation
tile_size = 128                # Spine A1; a case may pin a non-default size
[provenance]                   # §5.2 — the anti-circularity block
origin = "reference-impl"      # reference-impl | psd-composite | human-blessed
generator = "tools/gen-golden@a3f1c92"; blessed_by = "arch"; blessed_at = "2026-08-06"
evidence = "docs/assets/golden-evidence/chain3-colorburn.md"
[tolerance]                    # 07 §13.3.2 "Exact" tier by default
mean_de2000 = 0.5; p999_de2000 = 1.0; max_de2000 = 2.0
alpha_max = 1                  # output levels, compared separately
[[layers]]                     # ... the full stack, declaratively
```

`meta.json` is written by the producing run and records, per **ADR-018 rule (2)**: backend, adapter name, driver version, OS, `TILE_SIZE`, commit. *A diff that appears on one vendor and not another is a different bug from one that appears everywhere*, and without this you cannot tell them apart.

### 5.2 Generating goldens without circular reasoning

> **The trap:** render a scenario, look at it, think "about right", commit it as `expect.png`. You have blessed your own bug and built a machine that will defend it forever.

This is the default outcome unless a rule prevents it. **The rule:**

> **A golden is never blessed from our own output unless an independent authority verified that output first, and the evidence is committed alongside it.**

| `origin` | Source of truth | Verification required | Used for |
|---|---|---|---|
| `psd-composite` | Photoshop's own composite stored in the PSD ([`07` §13.3](./07-File-Formats.md)) | **None beyond the file's gates** — the reference implementation authored it | Every corpus-derived case. **Strongly preferred** |
| `reference-impl` | An **independently written** implementation — `tools/gen-golden`, sharing no code with `psyclone-core` | Its own conformance run against [`05` §14](./05-Compositing-and-Rendering.md) must be green; its commit hash is recorded | Synthetic scenarios with no PSD equivalent |
| `human-blessed` | A human looked and approved | **A committed evidence note** in `docs/assets/golden-evidence/` naming what was checked, against what, how. **Two approvers** | Last resort |

**"Independently written" is load-bearing.** `tools/gen-golden` is a separate crate with **no dependency on `psyclone-core`**, CI-enforced (`cargo tree -p gen-golden | grep psyclone-core` must be empty). It implements [`05`](./05-Compositing-and-Rendering.md)'s formulas the slow obvious way — no tiling, no mips, no caching, no GPU — and may take 30 s for a 256×256 image. Its only job is to be **differently wrong** from the production compositor, and a shared dependency destroys that property. It is the same crate that generated [`05` §14](./05-Compositing-and-Rendering.md)'s tables, which is why those tables are trustworthy.

**Bootstrapping honesty.** In Phases 0–1 the corpus is thin and `gen-golden` is young, so `human-blessed` is permitted more freely — but every one carries `blessed_until = "phase-2"`, and the harness **fails the build** on an expired blessing not yet re-derived from a `psd-composite` or `reference-impl` source. A temporary compromise with no scheduled end is a permanent one.

### 5.3 Diffing: metric, threshold, artefacts

**ΔE2000 in Lab**, matching [`07` §13.3.2](./07-File-Formats.md) so both tiers report in one unit. RMS is rejected for the same reason — dominated by flat areas, hides a badly-wrong small region. Reported per case: mean, P99.9, max, the count and bounding box of over-threshold pixels, and **alpha separately in output levels** (a composite right in RGB and wrong in alpha looks identical over white and is a real bug).

```rust
// crates/psyclone-testkit/src/golden/assert.rs
pub fn assert_golden(case: &Case, actual: &Image) -> GoldenOutcome {
    let expected = Image::load_png(&case.expect_path()).unwrap_or_else(|e| panic!(
        "missing golden for {}: {e}\nGoldens are never auto-created. Use \
         `pnpm golden:bless --case {}` and read §5.2 first — an unverified golden \
         is worse than no golden.", case.id, case.id));
    assert_eq!(actual.size(), expected.size(), "{}: size mismatch", case.id);
    let d = delta_e2000_map(&expected, actual, case.space);
    let t = &case.tolerance;
    let out = GoldenOutcome {
        mean_de: d.mean(), p999_de: d.percentile(99.9), max_de: d.max(),
        over_threshold: d.count_above(t.p999_de2000),
        worst_box: d.bbox_above(t.p999_de2000),
        alpha_max_levels: max_alpha_delta_levels(&expected, actual, case.depth),
    };

    if out.mean_de > t.mean_de2000 || out.p999_de > t.p999_de2000
        || out.max_de > t.max_de2000 || out.alpha_max_levels > t.alpha_max
    {
        // The triptych is not a nicety: debugging a blend bug from three images
        // takes minutes; from a scalar it takes hours (07 §13.3.2).
        write_triptych(&format!("tests/golden/artifacts/{}", case.id), Triptych {
            expected: &expected, actual,
            diff: d.amplified(AMPLIFY_16X),      // ×16, clamped, with a legend
            boxed: out.worst_box,
            meta: Meta::current(),               // backend / adapter / driver / OS / commit
        });
        panic!("golden {} failed\n  mean ΔE {:.3} (≤{:.3})  P99.9 {:.3} (≤{:.3})  \
                max {:.3} (≤{:.3})  alphaΔ {} levels (≤{})\n  {} px over threshold, \
                worst {:?}\n  artefacts: tests/golden/artifacts/{}/",
            case.id, out.mean_de, t.mean_de2000, out.p999_de, t.p999_de2000,
            out.max_de, t.max_de2000, out.alpha_max_levels, t.alpha_max,
            out.over_threshold, out.worst_box, case.id);
    }
    out
}
```

**Per-test overrides only, never a global tolerance.** Each case declares its own numbers, defaulting to [`07` §13.3.2](./07-File-Formats.md)'s **Exact** tier. Cases legitimately needing **Close** — non-separable modes, interpolated curves — say so plus a `tolerance.reason`; a tolerance without a reason fails schema validation. Every run emits `artifacts/summary.json` for all cases, pass or fail: the trend of mean ΔE across *passing* goldens (§10.4) tells you a month early that a suite is drifting toward red.

### 5.4 Anti-aliasing and GPU driver variance — the real problem

Goldens fail across machines for reasons unrelated to our code: rasterization fill-rule and pixel-centre conventions differ; transcendental precision is specified as a ULP *tolerance*, not a value ([`05` §11.3](./05-Compositing-and-Rendering.md)); FMA contraction is not controllable in GLSL ES 3.00 or WGSL; and a runner-image update silently changes the Mesa version, turning 300 goldens red on a PR that touched CSS.

ADR-018's **"Revisit if"** clause names exactly this and points at reference-software rasterization. **This document pulls that trigger pre-emptively** (see §16 / OQ-10-01 and the conflict note), because paying for it after 300 goldens exist costs a re-bless of all 300.

| Backend | CI rasterizer | Why this one | Gate |
|---|---|---|---|
| WebGPU, Linux | **lavapipe** (Mesa), exact version pinned in the container image | The only software Vulkan `wgpu`/Dawn accepts as an adapter; deterministic across runs | **Blocking** |
| WebGPU, Windows | **WARP** (D3D12 reference), pinned via the vendored DirectX Agility SDK | Microsoft's own reference; bit-stable per Agility version | **Blocking** |
| WebGL2, all | **SwiftShader** via ANGLE, pinned to the revision in the pinned Electron/Chromium | Chromium's own fallback — testing it also tests what a blocklisted user gets | **Blocking** |
| CPU compositor | none | Pure Rust, deterministic by construction | **Blocking** |
| Real GPUs (NVIDIA / AMD / Apple / Intel) | the actual driver | Reality | **Advisory** |

**"Pinned" means pinned to the container-image digest, not a package name.** The digest lives in `HARNESS.md`; bumping it is a PR that re-runs the whole suite and is reviewed as a golden update (§5.5). A rasterizer that floats is not a fixed point.

**Advisory runs are not just noise.** The nightly self-hosted job runs goldens on real GPUs; failures open or update one tracking issue per `(case, vendor, driver)` with the triptych attached. Two escalations make it real: a case failing on **≥ 2 vendors is promoted to blocking within 24 h** (multi-vendor divergence is our bug, not driver variance); and any case exceeding **3× its tolerance** on any vendor is triaged immediately (small divergences are physics, large ones are logic).

**On anti-aliasing specifically:** goldens avoid it. Scenario documents use axis-aligned rectangles and pre-rasterized content, so the composite has no geometry edges at all — only per-pixel blend arithmetic, which is what we want to test. Cases that genuinely need AA (dabs, vector masks, transforms) live under `cases/aa/` with explicitly looser tolerances and a comment stating the tolerance buys AA variance, not blend error. Separating them lets the strict cases stay strict.

### 5.5 Review workflow and approving updates

**A golden update is a specification change and is reviewed as one.**

1. `pnpm golden:bless --case <id>` refuses without `--origin`, and for `human-blessed` without an `--evidence` path that exists. It writes `expect.png`, updates `meta.json`, and appends to `tests/golden/CHANGELOG.md`: case id, old vs new ΔE against the *previous* golden, origin, justification.
2. The PR template's golden section is **mandatory when any `expect.png` changes** and asks three questions: what behaviour changed; which sibling-doc section authorises it; why the new image is *right*, not merely different. CI posts each changed golden's triptych as a PR comment, so a reviewer sees images without checking out the branch.
3. **A PR changing both an `expect.png` and the code producing it requires a second approver.** That combination is how a bug gets blessed, and it is the only two-approver rule in the project.
4. **Bulk re-blessing is blocked.** More than 20 changed goldens fails a check unless labelled `golden-bulk-approved` by a maintainer after reading the CHANGELOG diff. Rasterizer-pin bumps are the normal reason for one.

---

## 6. PSD conformance corpus

[`07` §13`](./07-File-Formats.md) owns the corpus definition, legal sourcing, the 16 coverage categories, the composite comparison, its four validity gates and the ΔE2000 metric. **None of that is restated here.** This section specifies what `07` leaves to this document: on-disk and CI organisation, manifest validation, skip enforcement, coverage tracking, and how the round-trip assertion is actually written.

### 6.1 Organisation and the public/private split

```
corpus/
├── MANIFEST.toml    # 07 §13.1: source, licence, generator, what it exercises,
│                    #           redistributable?, per-file thresholds, expectations
├── public/{blend,groups,clipping,masks,adjustments,effects,text,smartobjects,shapes,
│          depths,colormodes,large,compression,composite-trust,preservation,malformed}/
├── private/         # user-submitted; NEVER redistributed, access-controlled
└── derived/         # generated at test time; gitignored
```

Directory names are [`07` §13.2](./07-File-Formats.md)'s 16 categories one-to-one, so a coverage gap is visible as an empty directory. **The split is a CI split, not a convention:** `test:fidelity` runs the public corpus on standard runners in a network-isolated container with **no credentials at all**, which is how [`07` §13.1](./07-File-Formats.md)'s "a contributor without private access must still run the public suite green" is enforced rather than hoped for. `test:fidelity:private` runs on a credentialed runner, `main` and release only, and reports failures **without file names or thumbnails** — manifest id, metric, and a link into the access-controlled artefact store.

### 6.2 The per-file manifest entry

```toml
[[file]]
id = "blend/all-modes-over-gradient-ps2024"
sha256 = "9c1f…"                # content address; §12.2's fetcher verifies on every use
source = "generated"; licence = "CC0-1.0"; redistributable = true   # 07 §13.1
generated_by = "Photoshop 2024 25.9, Windows 11, sRGB IEC61966-2.1"
exercises = ["blend:all-28", "opacity:100+50", "fill-differs-from-opacity"]
categories = [1]                # 07 §13.2 category numbers
tagged_blocks = ["lsct", "iOpa", "lclr"]     # observed on read; feeds §6.4 coverage
[file.composite]                # 07 §13.3
expect = "compare"              # compare | skip:<reason> | xfail:<oq-id>
has_real_merged_data = true     # 07 §13.3.1 gate 1, verified on read
tier = "exact"; mean_de2000 = 0.5; p999_de2000 = 1.0   # per-file, tighten-only
[file.roundtrip]                # 07 §13.4
expect = "compare"; preserved_blocks = ["CAI ", "GenI"]  # byte-identical in generation 2
```

`tools/psd-corpus validate` runs per PR and fails on: a missing `sha256`; a file on disk absent from the manifest; an entry with no `exercises` tags; `redistributable = false` under `public/`; a `tier` looser than the previous commit's; an `xfail` naming an OQ id that exists in no doc.

### 6.3 The declared-skip mechanism

[`07` §13.3.1 gate 4](./07-File-Formats.md) is the rule — excluded by declaration, not by failure, and **an unexpected skip fails the build**. The mechanism:

| `expect` | Meaning | Runner | Build effect |
|---|---|---|---|
| `compare` | Full comparison at the declared tier | Run, assert | Fail on breach |
| `skip:<reason>` | Declared unsupported (`skip:zip-patterns`, `skip:cmyk-phase4`) | Do not compare; **record the skip and its reason** | Pass, subject to rules 2–3 |
| `xfail:<oq-id>` | Known divergence tracked by an open question | Run and compare | **Fail if it unexpectedly passes** |

Three rules turn this from a suppression list into a ratchet:

1. **An undeclared skip fails the build.** If the runner skips at runtime — `hasRealMergedData` false, a parse refusal, an unsupported colour mode — while the manifest said `compare`, that is a **failure**. This is what stops features quietly falling out of coverage, and [`07` §13.2 category 14](./07-File-Formats.md) exists to prove the skip logic itself works.
2. **A declared skip that would now succeed fails the build.** After each run, `skip:` files are re-attempted in a non-gating pass; a pass emits `UNEXPECTED PASS: … remove skip:zip-patterns`. Support that lands without a manifest update is support nobody knows we have.
3. **Every `skip:` reason is a member of a closed enum** in `corpus/SKIP-REASONS.toml`, each naming the phase or OQ that retires it. A reason with no retirement condition cannot be added.

Skip counts by reason print in the run summary and **go in the release notes**. "We skip 31 files for `cmyk-phase4`" is an honest capability statement; a silent skip is a lie.

### 6.4 Coverage tracking

"We have 200 files" says nothing. Four dimensions, computed from what the runner *actually parsed*, not from manifest claims:

| Dimension | Denominator | Phase-4 target | Enforcement |
|---|---|---|---|
| **Blend modes** | 28 keys ([`04` §4.1](./04-Document-Model.md)) × {opacity 100/50} × {fill = opacity, fill ≠ opacity} | **100%** | Blocking from Phase 2 |
| **Tagged blocks** | The [`07` §3](./07-File-Formats.md) table, split *modelled* / *preserved* | 100% of modelled; every observed preserved block round-trips byte-exactly | Blocking |
| **Descriptor keys** | Corpus-observed keys ([`07` §4.6, §13.5](./07-File-Formats.md)) | **100% before Phase 3 ships** | Blocking — `07` §13.5 already fails on an uncovered key |
| **Layer types × features** | `{raster, group, adjustment×17, fill×3, shape, text, smartobject} × {mask, vector mask, clipping, effects, blend-if, knockout}` | ≥ 90%, gaps named | Report; blocking on *regression* |

`corpus/COVERAGE.md` is written on every full run and CI fails if any dimension **decreases** relative to `main`. A ratchet is enforceable; an absolute target on a growing denominator is not.

### 6.5 Round-trip: compare the model, not the bytes

> **Byte-comparing `read → write` output against the original PSD is the wrong assertion, and a suite built on it is deleted within a month.**

Why: the format has legal freedom we are entitled to use — RLE vs ZIP vs raw ([`07` §13.2 cat. 13](./07-File-Formats.md)), padding, resource ordering, section-length encodings, the `cinf` large-length question ([`07` OQ-07-15](./07-File-Formats.md)) — and Photoshop itself does not produce identical bytes for two saves of one file. It would also *forbid every improvement*: writing ZIP-with-prediction at 16-bit ([`07` OQ-07-14](./07-File-Formats.md)) would fail every test while being strictly better output. And it answers a question nobody asked. Users care whether **reopening gives back their document** and whether **Photoshop opens it without a repair prompt** ([`00` §6 Phase 4](./00-Vision-and-Scope.md)).

```rust
// tests/fidelity/roundtrip.rs
#[test_each_corpus_file]
fn read_write_read_preserves_the_model(f: &CorpusFile) -> Result<()> {
    let g1 = open_psd(f.path())?;
    let g2 = open_psd_bytes(&write_psd(&g1, WriteOptions::from(f))?)?;

    // Gate 1 — structural equality of the MODEL. `DocumentFingerprint` covers the
    // layer tree, names, ids, blend params, masks, effect parameters and tile
    // content hashes; it excludes file offsets, compression choices and padding.
    assert_eq!(g2.fingerprint(), g1.fingerprint(),
        "model diverged across write/read:\n{}", diff_documents(&g1, &g2));

    // Gate 2 — preservation equality (rule P1.f). THIS one IS byte-exact, because
    // an opaque block we do not understand has no legal freedom: we must re-emit
    // exactly what we read. This is the only place byte comparison belongs.
    for (key, b1) in g1.preserved_blocks() {
        let b2 = g2.preserved_blocks().get(key)
            .unwrap_or_else(|| panic!("preserved block {key:?} lost on write"));
        assert_eq!(b1.bytes, b2.bytes, "preserved block {key:?} not byte-identical");
        assert_eq!((b1.ordinal, b1.large_length), (b2.ordinal, b2.large_length));
    }

    // Gate 3 — composite stability: generation 2 is no worse than generation 1.
    if f.composite.expect == Expect::Compare {
        let (d1, d2) = (composite_delta_e(&g1, f)?, composite_delta_e(&g2, f)?);
        assert!(d2.mean <= d1.mean + EPS,
            "generation 2 composite degraded: mean ΔE {:.4} -> {:.4}", d1.mean, d2.mean);
    }
    // Gate 4 — .psy transitivity (04 §9.5): psd → psy → psd preserves exactly what
    // psd → psd preserves. This stops .psy becoming a lossy intermediate.
    let via_psy = open_psd_bytes(&write_psd(
        &open_psy_bytes(&write_psy(&g1)?)?, WriteOptions::from(f))?)?;
    assert_eq!(via_psy.fingerprint(), g2.fingerprint(),
        "the .psy hop lost something the direct path kept");
    Ok(())
}
```

Gate 5 — *Photoshop opens it without a warning* — is not automatable without Photoshop and stays on §11's checklist over a fixed 20-file subset, per [`07` §13.4](./07-File-Formats.md). **Note the asymmetry, which is the whole design:** *modelled* data is compared **semantically** (we may re-encode it); *preserved* data is compared **byte-exactly** (we may not touch it). That is [`04` §1.2](./04-Document-Model.md)'s unknown-data escape hatch expressed as a test.

### 6.6 Corpus tiering — answers [`07` OQ-07-13](./07-File-Formats.md)

`[INFERRED]` proposal, for `07` to ratify:

| Tier | Selection | Size | Runs |
|---|---|---|---|
| **fast** | One file per [`07` §13.2](./07-File-Formats.md) category (16) + **every file that has ever failed** (sticky, never pruned) + files whose category maps to code changed in the PR | ~40, capped at 4 min | Every PR, blocking |
| **full** | Everything public | 200+ | Nightly + release, blocking for release |
| **private** | Everything private | unbounded | Nightly, credentialed runner, `main` only |

The sticky-failure rule is what makes the fast tier meaningful: a file that ever caught a regression stays in it, so the tier grows toward the files that actually find bugs.

---

## 7. TypeScript / UI testing

### 7.1 Unit (Vitest) — what is worth testing, and what is not

The UI owns zero pixels (Spine Rule 2), so five areas carry the real state machines:

| Area | Why | Example assertions |
|---|---|---|
| **Zustand stores** ([`03` §7](./03-Architecture-Overview.md), ADR-016) | They hold the document *mirror*; drift from the core is a whole bug class | `structureChanged: false` patches one entry rather than rebuilding; a `seq` gap throws (fatal, [`03` §6.3](./03-Architecture-Overview.md)) |
| **Options-bar schema** ([`02` §5.2](./02-UI-UX-Specification.md)) | Data driving both the bar and rich tooltips; a schema error is a runtime crash in a panel | Every control has a stable command id; every id resolves in the registry; overflow ordering is total and stable |
| **Coordinate transforms** ([`04` §2](./04-Document-Model.md)) | `DocPoint`/`ViewPoint`/`DevicePoint` at arbitrary zoom, rotation, DPR, flip. Half a pixel here is felt by every user of every tool | `doc→view→doc` is identity within 1e-9 at DPR 1/1.25/1.5/2/3; composition is associative |
| **Dock layout tree** ([`02` §3](./02-UI-UX-Specification.md)) | §7.3 | — |
| **Shortcut dispatch** ([`02` §10.4](./02-UI-UX-Specification.md)) | Scoped keymaps, chords, conflicts, platform mapping | A narrower scope shadows a wider one; conflicts are detected **at registration**, not on press; `Ctrl`→`⌘` except the documented exceptions |

**Not worth testing:** presentational components with no logic, colour tokens, `className` assertions, whether a `<div>` renders. They cost real maintenance and catch defects a human notices in one second.

### 7.2 Component (React Testing Library)

RTL for components with **behaviour**: layer row (drag, rename, visibility, clipping indicator), properties panel, validating dialogs, the command palette's ranking and keyboard model.

> **Canvas-adjacent components get thin tests, because the canvas is not the DOM.**

`ViewportHost` is tested for exactly four things: a canvas at the right backing-store size for the DPR; `OffscreenCanvas` transfer where supported with a clean fallback where not; pointer events forwarded to the input state machine in the right coordinate space; context torn down on unmount. **Never for what it drew** — that is §4 and §5, and every hour spent asserting pixels through jsdom builds a worse golden harness. The overlay layer (`src/viewport/overlay/`, imperative 2D, no React) gets *unit* tests on its geometry — ant-path generation, handle hit-testing, snap resolution — and no component tests at all.

**One structural test earns its keep here rather than in E2E: no React commit occurs during a scripted stroke.** [`03` R6](./03-Architecture-Overview.md) rates "React leaking into the hot path" high/high, and the ESLint rule forbidding `react` imports in hot-path directories only catches the syntactic version. Install a React profiler callback, replay 200 pointer samples through the input state machine, assert zero commits. Two seconds in Vitest, and a whole risk class becomes cheap to defend.

### 7.3 The dock/panel layout engine deserves real tests

[`02` §3](./02-UI-UX-Specification.md) specifies docks, columns, stacks, groups, tabs, icon rails, floating windows, seven drop-zone classes, tear-off, re-dock, and cascading empty-node removal. That is **pure logic over a tree with a nasty state space and no pixels** — the ideal unit target, and where an untested implementation produces a stream of "my panel disappeared" reports that are miserable to reproduce.

- **Drop-zone resolution is total and deterministic**: over a grid of drop points on a synthetic layout, exactly one zone resolves and always the same one. Precedence (zones 1–7, `Ctrl/⌘` forcing tear-off) asserted at every boundary — the 24 px column edge and 32 px dock edge, including ±1 px.
- **Every mutation preserves the layout invariants**, as a `fast-check` property: no empty group survives a commit; no column has zero stacks; `activeTab` always names a member of its group; floating geometry stays within the display union; the tree is acyclic with exactly one parent per node.
- **Workspace persistence round-trips**, including `schemaVersion` migration from every historical version, and an unreadable workspace falls back to Essentials with a non-blocking toast ([`02` §3.4](./02-UI-UX-Specification.md)) — asserted with a deliberately corrupted fixture.
- **Responsive collapse is monotone**: 1920 → 900 px passes [`02` §2.3](./02-UI-UX-Specification.md)'s four breakpoints in order and re-expanding restores prior state; the canvas viewport never drops below 320×240 (docks yield first, P2).
- **Undoing a drag restores the exact prior tree**, sizes included.

Target: **~120 tests** for the layout engine alone — the largest concentration of testable logic in the UI package, and worth it.

### 7.4 Accessibility — what is honestly achievable

**Achievable and gated:** `axe-core` via `vitest-axe` on every dialog, panel and menu, blocking on `serious`/`critical` — panels are ordinary DOM and there is no excuse; full keyboard reachability per [`02` §12](./02-UI-UX-Specification.md) (`F6` region cycling, in-dock tab/row navigation, focusable splitters, focus-trapped popovers with restoration, `Esc` closing the innermost overlay); a completeness check that every command has a rebindable key path; contrast computed from `packages/tokens` in both themes; a reduced-motion branch for every token-set animation and a static frame for rich tooltips ([`02` §11.4](./02-UI-UX-Specification.md)); screen-reader labelling and live regions for panel structure, layer rows and progress.

**Not achievable, and we say so rather than pretending:** the canvas is not meaningfully accessible to a screen reader — a 60-layer composite has no text equivalent, so we provide an accessible **layer tree** (the document's real structure, genuinely navigable) and do not pretend the pixels are described. Direct manipulation — painting, dragging a transform handle, sampling a colour — has no keyboard equivalent that is not a parody; where one exists it is numeric entry in the options bar, and that is what we document. Colour-dependent workflows cannot be made colour-blind-accessible without changing what the tool does; we ship soft-proof and channel views and are honest about the limit. **The product's accessibility statement is generated from this list**, so the claim and the suite cannot drift apart.

---

## 8. Cross-boundary integration testing

[`03` §6](./03-Architecture-Overview.md) is the most important interface in the system and its failures are asynchronous, ordering-dependent and memory-unsafe-adjacent. These run in Vitest against a **real `psyclone-wasm` release build** — never a mock, because a mocked boundary tests the mock.

### 8.1 Batching, the change feed, errors, versioning

| Test | Asserts |
|---|---|
| `batch_flushes_on_raf` / `at_256_commands` / `at_4ms` | All three flush triggers fire independently ([`03` §6.3](./03-Architecture-Overview.md)); N `submit()` calls between frames become one crossing ([`08` B.4.5](./08-Performance-and-Tech-Decisions.md)'s 32/frame budget) |
| `atomic_batch_rolls_back_entirely` | A batch failing at command 3 of 5 leaves `revision` unchanged and the document byte-identical — "never returns a partially-applied batch" |
| `streaming_batch_defers_invariant_check` | `'streaming'` skips per-batch validation and runs it at `EndStroke` |
| `seq_gap_is_fatal` | A dropped batch is a fatal protocol error, not a recovery attempt |
| `base_revision_conflict_rejects` | A stale `baseRevision` yields `RevisionConflict` and the documented refresh path works |
| `transitive_dirt_is_reported` | An edit under an adjustment layer lists that layer in `invalidatedLayers` — the UI never infers dirt ([`03` §6.1](./03-Architecture-Overview.md)) |
| `dirty_rects_arrive_coalesced_and_tile_aligned` | Assert rect **count** and alignment, not merely coverage — the UI never sees 400 one-dab rectangles |
| `notifications_coalesce_per_raf` | ≤ 1 notification per document per tick; `progress` rate-limited to 10 Hz |
| `every_error_code_is_reachable` | One test per [`03` §6.6](./03-Architecture-Overview.md) `CoreErrorCode`, asserting the structured error, `retryable` and `commandIndex`. An unreachable code is dead code or a lie in a type. Includes `cancelled_never_surfaces`: 50 superseded viewport jobs produce zero user-facing errors |
| `panic_poisons_and_recovers` | `__test_panic()` → `Poisoned` on every in-flight promise, worker teardown, respawn, journal replay ([`03` §9.6](./03-Architecture-Overview.md)); 5 uncommitted ops recover to the last checkpoint with no loss beyond it |
| `protocol_handshake_matrix` | [`03` §6.7](./03-Architecture-Overview.md)'s three rows, plus `tests/protocol/`'s previous-minor command corpus replayed against the current core; and `codegen:types` idempotence — CI regenerates `shared-types` and fails on any diff |

### 8.2 The WASM memory-growth view-invalidation hazard — the dedicated regression test

[`03` §6.5](./03-Architecture-Overview.md) states the hazard and [`03` R1](./03-Architecture-Overview.md) rates it high/high: *"This bites every WASM project exactly once, and it always costs a day."* The three-part guard (epoch stamping, deferred grow, scoped views) is only real if a test **forces a grow at the exact moment a view is live** — which never happens by accident.

The hook, compiled only into the test artifact:

```rust
#[wasm_bindgen] #[cfg(feature = "test-hooks")]
pub fn __test_force_grow(pages: u32) -> u32 { crate::memory::grow_at_safepoint(pages) }

/// Deliberately violates guard #2, to prove guard #1 catches it.
#[wasm_bindgen] #[cfg(feature = "test-hooks")]
pub fn __test_grow_ignoring_leases(pages: u32) -> u32 { crate::memory::grow_unchecked(pages) }
```

```ts
// tests/integration/memory-epoch.spec.ts   (03 §6.5, architectural risk R1)
it('poisons a view minted before a grow, instead of returning wrong pixels', async () => {
  const doc = await core.createDocument({ width: 512, height: 512, depth: 8 });
  const lease = await core.leaseTiles({ documentId: doc, store: 'layer0',
    coords: [{ x: 0, y: 0 }], level: 0, intent: 'read' });
  const escaped = lease.views[0].bytes;         // the forbidden pattern, on purpose
  core.__test_grow_ignoring_leases(64);         // force the hazard
  // Guard #1 must fire. The forbidden failure mode is `escaped` silently reading
  // zeroes (detached buffer) or reading a different tile.
  expect(() => lease.release())
    .toThrowError(expect.objectContaining({ code: 'MemoryEpochStale' }));
  expect(escaped.byteLength).toBe(0);           // observably dead, not quietly wrong
});

it('defers a grow requested while a lease is open (guard #2)', async () => {
  const epoch0 = core.memoryEpoch();
  await withTiles(core, req, async (views) => {
    expect(await core.__test_request_alloc(256 << 20)).toBe('WouldGrow');  // queued
    expect(core.memoryEpoch()).toBe(epoch0);                               // not grown
    for (const v of views) expect(v.bytes.byteLength).toBeGreaterThan(0);
  });
  await core.drainSafepoint();
  expect(core.memoryEpoch()).toBe(epoch0 + 1);  // drains after the lease closed
});

it('keeps the no-escaping-tile-view lint live (guard #3)', async () => {
  const { messages } = await lintFixture('escaping-tile-view.tsx');
  expect(messages.map(m => m.ruleId)).toContain('psyclone/no-escaping-tile-view');
});

it('survives a grow storm during a scripted stroke', async () => {
  // The realistic version, and the one that would have caught the bug in the
  // wild: growth under load, asserted by output equivalence, not a counter.
  expect(hash(await replayStroke({ grows: 'every-37th-sample' })))
    .toBe(hash(await replayStroke({ grows: 'none' })));
});
```

---

## 9. E2E testing

Playwright driving the **packaged** Electron app via `_electron` (ADR-018), which is explicit about the cost: slow, needs a real runner, so the tier "must stay small and deliberate."

**≤ 40 tests, forever.** Each must be a user journey crossing ≥ 3 subsystems; anything testable lower is tested lower.

| # | Journey | Asserts (never pixels) |
|---|---|---|
| E1 | Open a PSD → canvas shows content, layers panel populated | Layer count/names/order; a first paint occurred |
| E2 | Paint a stroke → undo → redo | `revision` advanced then returned; history entry labels; a repaint notification |
| E3 | Save `.psy` → close → reopen | Model fingerprint via a debug query equals the pre-save fingerprint |
| E4 | Export PNG | The file exists, decodes, has the right dimensions |
| E5 | Two documents in tabs → switch → edit → switch back | Per-document history and selection survive the switch (ADR-005) |
| E6 | Kill the worker mid-edit | Recovery dialog appears; document restores to the last checkpoint |
| E7 | Drag-dock a panel → save workspace → restart | Layout tree equality |
| E8 | Launch with `--disable-gpu` | Backend reported as WebGL2/CPU in diagnostics; canvas painted |
| E9 | 60 s scripted stroke | Zero React commits; no frame > 33 ms, from [`08` B.4.1](./08-Performance-and-Tech-Decisions.md)'s counters |
| E10 | Open a malformed PSD | `CodecError` surfaced per [`02` P7](./02-UI-UX-Specification.md); no crash; app still responsive |

The remaining ~30 are platform variants of these plus a few dialog flows.

> **The hard rule: E2E tests never assert on pixel values. Not one. Not "the canvas is not blank." Not a screenshot comparison.**

A pixel assertion in Playwright is a golden-image test on the wrong foundation — a real GPU with an unpinned driver, no ΔE metric, no per-case tolerance, no triptych, no provenance record. It will be flaky, it will be suppressed, and its suppression will hide a real regression. §5 has that machinery. E2E asserts DOM state, the app's own instrumentation (revision, history, backend, frame counters, `ChangeNotification` traffic via a test-only diagnostic channel), filesystem effects and process lifecycle. **"A paint happened" is a `compositeDirty` notification, not a colour.**

**Fixtures** live in `tests/fixtures/e2e/` and are the smallest documents that exercise the journey — a 3-layer 512×512 PSD with one clipped layer and one mask, a blank 1024×1024 `.psy`, a 2-file tab set, one truncated PSD. All checked in, under 2 MB total, because fetching from the corpus cache would add a network dependency to the flakiest tier.

**Flakiness budget, enforced:** retries = 1, and a test passing only on retry is **recorded as flaky, not as passing**; budget **≤ 2% over a rolling 50 runs per test**, computed by `tools/perf-report flake`; a test over budget is **quarantined within one week** (non-blocking `@quarantine` project, issue opened automatically) and **deleted if not fixed within 30 days** — a permanently quarantined test is a lie in the test count. `test.slow()` and bare `waitForTimeout` are lint-banned: waits are on conditions the app exposes, never on wall-clock.

---

## 10. Performance regression testing

[`08` B.4.6](./08-Performance-and-Tech-Decisions.md) defines the three gates and [`08` B.5](./08-Performance-and-Tech-Decisions.md) the 14 benchmarks. This section specifies the **statistics**, because naive perf CI is worse than none: a gate that fires on noise is disabled within two weeks, and once disabled it never comes back.

### 10.1 The 14 benchmarks as tests

| Class | Benchmarks | Gate |
|---|---|---|
| **Zero-variance (counters)** | `boundary-crossing-census`, `gpu-state-census`; the mip-level assertion in `composite-viewport`; byte-identity in `psd-save-roundtrip` | **Exact equality.** No statistics, no band; fails on first change |
| **Low-variance (bytes)** | `memory-profiles`, peak allocation in `psd-open-corpus`, history bytes in `undo-redo-storm` | ±10% vs [`08` B.2](./08-Performance-and-Tech-Decisions.md); deterministic within a build |
| **High-variance (time)** | `brush-stroke-replay`, `composite-viewport`, `zoom-pan-sweep`, `adjustment-drag`, `filter-kernels`, `cache-thrash`, `cold-start`, `psd-open-corpus`, `undo-redo-storm` | §10.2's rolling-baseline statistics |
| **One-shot** | `tile-size-sweep` (ADR-013's constant-locking run) | Not a gate — an experiment, run on demand, result written back into ADR-013 |

[`08` B.4.6](./08-Performance-and-Tech-Decisions.md) is right that the **counter gate is the highest-signal gate in the set**: an extra composite pass, a lost batch, a bypassed atlas are *algorithmic* regressions that timing noise hides entirely and that compound. It is also the only perf gate that can run on a shared cloud runner, because it does not measure time.

### 10.2 The noise problem, solved concretely

Noise comes from shared CPUs, thermal throttling, frequency scaling, co-tenant I/O, ASLR-induced cache layout, allocator state and GPU-side scheduling; run-to-run variation on a shared runner is routinely 20–40% at millisecond scale `[INFERRED]`, and [`08` OQ-08-12](./08-Performance-and-Tech-Decisions.md) already flags that the 10%/20% bands came from experience. Six mechanisms, all required together:

1. **A pinned self-hosted runner with a real GPU** ([`08` B.4.6](./08-Performance-and-Tech-Decisions.md)) — a benchmark on a shared cloud VM measures the cloud. Dedicated, fixed frequency governor, hyper-threading off, process pinned to a fixed core set.
2. **N repetitions with warmup discarded** — 15 reps, first 3 dropped.
3. **Median and MAD, not mean and stddev** — one thermal spike destroys a mean and barely moves a median.
4. **Outlier rejection by MAD before summarising**, with the drop count reported. Dropping > 3 of 12 marks the run **unreliable**, not regressed — a different signal that must not be conflated.
5. **A rolling baseline** — the median of the last 20 green runs on `main`, in `bench/history.ndjson`. Hardware drifts and OSes update; a hand-committed absolute number goes stale and gets bumped without thought.
6. **A two-condition gate plus a repeat requirement.** A regression must breach **both** a relative band *and* a noise-relative band, and a time-based breach must occur **twice consecutively** to block. Counter and hard-budget breaches block on the first occurrence — they have no noise to be confused by.

```js
// tools/perf-report/gate.mjs
const RELATIVE_BAND = { p50: 0.10, p95: 0.20 };   // 08 B.4.6; see OQ-08-12 / OQ-10-03
const NOISE_SIGMAS = 3, BASELINE_RUNS = 20;

const median = a => { const s=[...a].sort((x,y)=>x-y), m=s.length>>1;
  return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
const mad = (a, med) => 1.4826 * median(a.map(x => Math.abs(x - med)));

/** Reject outliers by MAD, then summarise. An over-noisy sample set is reported
 *  as UNRELIABLE — never silently treated as a pass or a fail. */
function summarise(raw, warmup = 3) {
  const s = raw.slice(warmup), m0 = median(s), d0 = mad(s, m0);
  const kept = d0 === 0 ? s : s.filter(x => Math.abs(x - m0) <= NOISE_SIGMAS * d0);
  const dropped = s.length - kept.length;
  if (dropped > 3) return { status: 'UNRELIABLE', dropped, n: s.length };
  const m = median(kept);
  return { status: 'OK', p50: m, p95: pct(kept, 95), mad: mad(kept, m), dropped };
}

export function gate(bench, samples, hardBudgetMs, history) {
  const cur = summarise(samples);
  if (cur.status === 'UNRELIABLE')
    return { verdict: 'RERUN', why: `dropped ${cur.dropped}/${cur.n} as outliers` };
  // (a) 08 B.1 hard budget — absolute, blocks on first breach.
  if (hardBudgetMs != null && cur.p95 > hardBudgetMs)
    return { verdict: 'FAIL',
      why: `p95 ${cur.p95.toFixed(2)}ms exceeds the 08 B.1 hard budget ${hardBudgetMs}ms` };

  const base = history.greenRuns(bench, BASELINE_RUNS);
  if (base.length < 5) return { verdict: 'PASS', why: 'baseline still warming up' };
  const bP50 = median(base.map(r => r.p50)), bP95 = median(base.map(r => r.p95));
  const bNoise = median(base.map(r => r.mad)) || 1e-9;

  // (b) BOTH must hold. Relative alone fires on a quiet benchmark whose 10% is
  //     0.2 ms; noise-relative alone fires when the baseline is unusually stable.
  const relBreach = cur.p50 > bP50 * (1 + RELATIVE_BAND.p50)
                 || cur.p95 > bP95 * (1 + RELATIVE_BAND.p95);
  const noiseBreach = (cur.p50 - bP50) > NOISE_SIGMAS * bNoise;
  if (!(relBreach && noiseBreach))
    return { verdict: 'PASS', why: `p50 ${cur.p50.toFixed(2)} vs base ${bP50.toFixed(2)}` };

  // (c) One breach warns and auto-re-runs; two consecutive breaches block.
  const verdict = history.lastVerdict(bench) === 'WARN' ? 'FAIL' : 'WARN';
  return { verdict, why:
    `p50 ${cur.p50.toFixed(2)}ms vs baseline ${bP50.toFixed(2)}ms ` +
    `(+${(100*(cur.p50/bP50-1)).toFixed(1)}%, ${((cur.p50-bP50)/bNoise).toFixed(1)}σ)` +
    (verdict === 'WARN' ? ' — first breach, re-running' : ' — second consecutive breach') };
}
```

### 10.3 What fails the build vs what files a warning

| Outcome | Condition |
|---|---|
| **FAIL** | Any counter-gate inequality; any [`08` B.1](./08-Performance-and-Tech-Decisions.md) hard-budget breach; a memory-gate breach > 10%; a second consecutive time regression |
| **FAIL** | `composite-viewport`'s mip-level assertion — [`08` B.5](./08-Performance-and-Tech-Decisions.md) calls a wrong mip choice "a correctness failure here, not a slow one" |
| **FAIL** | `psd-save-roundtrip` byte-identity below 100% — "a correctness gate wearing a benchmark's clothes" |
| **WARN** | First time-based breach; a `criterion` micro regression under 25%; golden ΔE drift; a missed stretch target |
| **RERUN** | Sample set rejected as unreliable — auto re-dispatch twice, then WARN with `flaky-runner` |
| **NEVER a gate** | Anything derived from GPU timer queries ([`08` B.4.4](./08-Performance-and-Tech-Decisions.md): a metric that vanishes on some machines cannot be a threshold) |

**Baseline updates require an explicit commit with the reason** ([`08` B.4.6](./08-Performance-and-Tech-Decisions.md)). `tools/perf-report` refuses to write a *worse* baseline without `--accept-regression="<reason>"`, and the reason lands in `bench/CHANGELOG.md`. A regression is never fixed by moving the baseline without one. The `noisy` allowlist is a file — `bench/noisy.toml`, one entry per metric with a reason, a wider band and a **mandatory `review_by` date; an expired entry fails the build**. "The temptation to grow it is exactly how a benchmark gate dies," and an expiry date is the cheapest defence available.

### 10.4 Tracking the trend

`bench/history.ndjson` is append-only — commit, timestamp, runner id, all samples, summary, verdict, and [`08` B.4.1](./08-Performance-and-Tech-Decisions.md)'s `FrameRecord` counters — committed to a separate `perf-history` branch to keep it out of the main diff. `tools/perf-report dashboard` publishes a static page from the nightly job: one sparkline per benchmark over 90 days, commit annotations, hard budget and stretch target as rules, noise band shaded. Three things it shows that a single-run gate structurally cannot: **slow drift** (2%/week for ten weeks is a 22% regression that never trips a 10% band); **step changes correlated with dependency bumps** (the Electron 8-week treadmill, [`03` R4](./03-Architecture-Overview.md), is the usual culprit); and **variance changes** — a benchmark whose MAD triples has become non-deterministic, which is a bug even when the median is unchanged. The page also carries the golden mean-ΔE trend (§5.3) and the coverage ratchet (§6.4), so one URL answers "is the product getting worse in any measurable dimension."

---

## 11. Manual & exploratory testing

Automation cannot answer "does this feel right," and in a tool people hold a pen against for eight hours, feel is the product. `docs/checklists/manual-release.md`, run at **every phase exit and before every release**, results recorded with the hardware used.

**11.1 Brush feel and latency.** Not "is the number under 32 ms" — that is [`08` P1](./08-Performance-and-Tech-Decisions.md) and `bench/brush-stroke-replay`. The human question is whether the line *arrives under the nib*. Slow arcs, fast flicks, tight hatching, at 100% / 400% / 12% zoom. Check taper on a fast lift-off; no catch-up snap after a fast stroke; no dropped segments at direction reversals; no perceptible difference between the first stroke after launch and the hundredth. **Latency is a distribution, and humans feel its tail.**

**11.2 Colour accuracy on a calibrated display.** [`00` §7](./00-Vision-and-Scope.md) is explicit that Chromium approximates display ICC profiles parametrically and that LUT-based calibrator profiles are not applied faithfully, so this cannot be automated on the display path at all. With a calibrated wide-gamut monitor and a colorimeter: open a known-value target, sample patches, compare measured against expected; P3 vs sRGB documents side by side; soft-proof against a printed reference where one exists. **Record the measurements** — the trend across releases is worth more than any single reading.

**11.3 Tablet and stylus on real hardware, per platform.** The least automatable area and the one with the most platform-specific failure.

| Platform | Devices | Check |
|---|---|---|
| Windows | Wacom (Intuos/Cintiq), Huion, Surface Pen, XP-Pen | Windows Ink on and off; pressure-curve continuity; tilt; barrel buttons; palm rejection; **the driver's own pressure test app agreeing with ours** |
| macOS | Wacom; Apple Pencil via Sidecar | Pressure and tilt across Sidecar's added latency; trackpad gesture conflicts |
| Linux | Wacom via `libinput` | Pressure at all; button mapping; the perennial X11-vs-Wayland difference |
| iPadOS (Phase 5) | Apple Pencil Pro / 2 | Squeeze, hover, double-tap; the honest comparison against PencilKit's ~9 ms ([`08` P2](./08-Performance-and-Tech-Decisions.md)) |

**11.4 HiDPI and multi-monitor.** Drag the window between a 1× and a 2× display **mid-stroke**. Check: re-rasterization at the new DPR with no visible seam; crisp UI text; aligned cursor hotspots; fractional scaling (125/150/175% on Windows) producing no half-pixel offsets in the overlay; a maximized window on a rotated display.

**11.5 The 20-real-client-PSDs test.**

> **The single most valuable manual test for this product, and nothing automated substitutes for it.**

Twenty real PSDs from real working designers — layered comps, retouching files with dozens of adjustment layers and clipping masks, packaging art with spot channels, UI kits with hundreds of groups and smart objects, files from five Photoshop versions. Open each. **Look at it**, next to Photoshop, on the same display.

Why it beats the automated corpus, which is otherwise excellent: the corpus tests what we *thought to include*. Real files contain what we did not think of — a warped text layer inside a smart object inside a clipping mask; a layer effect whose global angle differs from the document's; a 2011 file with a legacy `lrFX` block; a group nested nine deep. The failure it catches is **"it opens, no test fails, and it looks subtly wrong"** — exactly the failure that loses the user inside [`07`](./07-File-Formats.md)'s ninety seconds. Procedure: open, look, note differences, then **add the smallest reproducing file to the corpus** ([`07` §13.1](./07-File-Formats.md)'s user-submitted row governs permissions). Every run should grow the automated corpus; if it does not, either the corpus is complete or nobody looked hard enough.

**11.6 The rest of what only a human notices.** Menu and shortcut sanity after a refactor; error-message tone and accuracy; eight hours of continuous use (memory creep, handle leaks, cache growth); first-run on a clean machine; uninstall leaving nothing behind; a machine with a blocklisted GPU; and the disk filling mid-save.

---

## 12. Test data management

### 12.1 Fixture organisation and generation

| Location | Contents | Size policy | In git? |
|---|---|---|---|
| `crates/*/tests/data/` | Blend vectors JSON, descriptor byte snippets, tiny fixtures | < 64 KiB each | **Yes** |
| `tests/fixtures/` | E2E and integration documents, corrupted files, workspace JSON | < 256 KiB each, < 2 MB total | **Yes** |
| `tests/golden/cases/` | `case.toml`, `expect.png`, `meta.json` | < 256 KiB per PNG | **Yes** (§12.2) |
| `corpus/public/` · `corpus/private/` | The PSD corpus | 1–500 MB per file | **No** — fetched |
| `fuzz/corpus/` | Minimised fuzz corpora | ≤ 8 MB per target | **Yes**, minimised |
| `bench/history.ndjson` | Perf history | grows | **Yes**, `perf-history` branch |

Fixtures are **generated, not hand-made**, wherever generation is deterministic — a generator is reviewable, a 40 KB blob is not. `tools/gen-blend-vectors` produces [`05` §14.6](./05-Compositing-and-Rendering.md)'s JSON; `tools/gen-golden` produces goldens (independent impl, §5.2); `tools/gen-fixtures` produces synthetic PSDs, `.psy` files and corrupted variants from a fixed seed, byte-identical across platforms; `tools/psd-corpus` fetches, verifies, minimises, seeds fuzz, validates the manifest and reports coverage; `tools/perf-report` runs, gates, dashboards and reports flake. **CI regenerates every committed generated artifact and fails if the tree differs**, the same discipline [`03` §6.7](./03-Architecture-Overview.md) applies to `shared-types` — a generated file that has been hand-edited is a silent divergence between spec and test.

### 12.2 Large binaries: fetch-on-demand, not Git LFS

**Decision: a content-addressed fetch-on-demand cache for the PSD corpus; plain git for goldens and small fixtures. Git LFS is rejected.**

The arithmetic. A 200-file public corpus averaging ~25 MB with several 100–500 MB PSBs is **6–10 GB**. Goldens are 256×256–512×512 PNGs at ~40–120 KB after `oxipng -o4`; 350 cases ≈ **28 MB**, and at ~3 revisions each over the project's life, ~**85 MB of git history** — entirely tolerable.

**Why not LFS for the corpus:** metered bandwidth a nightly three-OS matrix will exhaust; `git clone` pulling gigabytes a contributor working on a React panel does not need; forks inheriting broken LFS configuration; and the specific failure where a contributor without the filter checks out **pointer text files** and gets parse errors that look like real bugs. LFS also cannot express [`07` §13.1](./07-File-Formats.md)'s public/private split with different access control per file, which is a hard requirement.

**The fetcher** — `tools/psd-corpus fetch [--tier fast|full|private] [--verify-only]` — reads `sha256` from `MANIFEST.toml`, resolves into `$PSYCLONE_CORPUS_CACHE` (default `~/.cache/psyclone/corpus/<sha[0:2]>/<sha>`), downloads only what is missing from an S3-compatible bucket (public prefix unauthenticated, private credentialed), and **verifies the hash on every use, not only on download** — a corrupted cache entry must fail loudly, not surface as a mysterious parse error. Content addressing gives dedupe and immutability free: a file's bytes are its name, so "the corpus changed under me" cannot happen. CI caches the directory keyed on `MANIFEST.toml`'s hash, so the fetch is usually a no-op; `--verify-only` runs per PR and catches "added to the manifest, forgot to upload."

**Goldens stay in plain git** because they must be **reviewable as images in a pull request** — the whole §5.5 workflow depends on a reviewer seeing the diff inline, and an indirection there would kill the one process control that keeps goldens honest.

### 12.3 Determinism requirements

1. **No test reads the wall clock.** A `Clock` trait is injected; `clippy` denies `SystemTime::now` outside `psyclone-core::sched`.
2. **No unseeded RNG.** Every seed is explicit and prints on failure; `proptest` seeds persist to `regressions/`.
3. **Iteration order is deterministic.** `HashMap` order is never depended on; ordered output uses `BTreeMap` or an explicit sort. This is the most common source of "passes locally, fails in CI."
4. **Thread count does not change results.** Every parallel path (`rayon` over tiles, the worker pool) is tested at 1, 2 and N threads and asserted identical — the property that makes [`05` §11.2](./05-Compositing-and-Rendering.md)'s two-executor design safe.
5. **`TILE_SIZE` does not change results** — property P-4.
6. **No writes outside `target/` or a `tempfile` directory.** State left behind makes each run depend on the last.
7. **Fixed-precision float formatting in snapshots**, never `{:?}` on an `f32`, whose shortest-round-trip representation varies with the Rust version.

---

## 13. CI/CD pipeline

### 13.1 The matrix

Axes: **OS** {ubuntu x64, windows x64, macos-14 arm64} × **backend** {cpu, webgpu-sw, webgl2-sw, real-gpu} × **bit depth** {8, 16, 32}. A full cross is 36 jobs, most testing nothing new; the selected cells and their reasons:

| Job | OS | Backend | Depth | Why this cell |
|---|---|---|---|---|
| `test:rust` | all 3 | cpu | 8, 16 | Endianness, `f32` codegen and `HashMap` seeding differ by target |
| `test:conformance` | ubuntu, windows | webgpu-sw, webgl2-sw, cpu | 8, 16, 32 | The four-oracle matrix needs both software GPU stacks; **A6 makes depth a different render target**, hence different code |
| `test:golden` | ubuntu, windows | webgpu-sw, webgl2-sw | 8, 16 | WARP and lavapipe disagree in different ways; both must be green |
| `test:golden:advisory` | self-hosted | real-gpu (NVIDIA / AMD / Apple) | 8 | §5.4's escalation rules |
| `test:integration` | ubuntu | cpu | 8 | The boundary is OS-independent; `build:wasm` covers the target differences |
| `test:e2e` | all 3 | real-gpu | 8 | E2E is about the shell, which is where OS differences live |
| `test:fidelity` | ubuntu | cpu | 8, 16 | The composite comparison is CPU-path by design ([`07` §13.3.1 gate 5](./07-File-Formats.md): identity colour management) |
| `bench` | self-hosted | real-gpu | 8 | [`08` B.4.6](./08-Performance-and-Tech-Decisions.md): pinned runner, real GPU, no co-tenants |

**Not crossed:** goldens on macOS (no software rasterizer we can pin as tightly; the advisory job covers Apple Silicon); 32-bit everywhere (Phase 4+, and the CPU conformance cell covers the arithmetic); E2E × backend (E8 covers degradation explicitly, and a full cross triples the slowest tier for almost no information).

### 13.2 Stage ordering with fail-fast

```mermaid
graph TB
    subgraph S0["Stage 0 — gate (≤3 min, fail-fast)"]
        A1["lint · clippy · fmt · eslint · depcruise"] --- A2["typecheck"]
        A2 --- A3["codegen drift: shared-types · shaders · blend-vectors"]
    end
    subgraph S1["Stage 1 — build (≤8 min, parallel)"]
        B1["build:wasm release — 4 MB gz budget"] --- B2["build:napi × 6"]
        B2 --- B3["build:xcframework — must keep compiling"] --- B4["build ui + desktop"]
    end
    subgraph S2["Stage 2 — correctness (≤10 min, parallel)"]
        C1["test:rust — unit + property"] --- C2["test:conformance — 4 oracles × 05 §14"]
        C2 --- C3["test:unit vitest"] --- C4["test:integration — boundary + memory epoch"]
        C4 --- C5["fuzz smoke — 60 s × 6"]
    end
    subgraph S3["Stage 3 — fidelity (≤10 min, parallel)"]
        D1["test:golden — software rasterizer"] --- D2["test:fidelity fast tier — 40 files"]
        D2 --- D3["a11y axe"]
    end
    subgraph S4["Stage 4 — main only"]
        E1["test:e2e × 3 OS"] --- E2["bench gate — counters + rolling baseline"]
    end
    subgraph S5["Nightly"]
        F1["fidelity full + private · proptest deep 8192 · fuzz 30 min/target"]
        F2["miri · golden advisory real GPU · psd-tools differential (07 §13.6)"]
        F3["bench trend + dashboard"]
    end
    subgraph S6["Release tags"]
        G1["full nightly set · package · sign · notarize"]
        G2["manual checklist §11 — HUMAN GATE"]
    end
    S0 --> S1 --> S2 --> S3 --> S4 --> S6
    S5 -.->|"regressions open issues"| S0
    style S0 fill:#1f2937,color:#fff
    style S2 fill:#1f2937,color:#fff
    style G2 fill:#7f1d1d,color:#fff
```

**Fail-fast is per stage, not global.** Stage 0 cancels everything downstream — no point compiling code that does not lint. Inside stages 2 and 3 jobs run to completion even when a sibling fails, because "conformance *and* golden failed" is a materially different diagnosis from "conformance failed", and re-running to find out wastes ten minutes.

### 13.3 Runtime targets, required checks, retention

| Stage | Target | Cap | Blocking on PR |
|---|---|---|---|
| 0 gate | 2 min | 3 min | **Yes** |
| 1 build | 6 min | 8 min | **Yes** |
| 2 correctness | 8 min | 10 min | **Yes** |
| 3 fidelity | 7 min | 10 min | **Yes** |
| 4 main-only | 25 min | 40 min | Blocking on `main` |
| 5 nightly | 90 min | 3 h | Opens issues |
| 6 release | 4 h incl. human gate | — | **Yes** |

**Required checks:** `lint`, `typecheck`, `codegen-drift`, `build:wasm`, `build:napi`, `build:xcframework`, `test:rust`, `test:conformance`, `test:unit`, `test:integration`, `test:golden`, `test:fidelity:fast`. **`build:xcframework` is required although nothing consumes it** — [`03` §12.3](./03-Architecture-Overview.md) is right that the escape hatch is insurance only while it compiles, and finding out in a day beats month 18.

| Artifact | Retention | Why |
|---|---|---|
| Golden failure triptychs · E2E traces and videos (failures only) | 30 / 7 days | Long enough to debug, short enough not to accumulate |
| Conformance matrix JSON | 90 days | Correlating a divergence with a driver change needs history |
| Fidelity reports + triptychs | 90 days public; **7 days private** (metadata only after) | [`07` §13.1](./07-File-Formats.md)'s access control |
| `bench/history.ndjson` · fuzz crash reproducers | **Forever**, committed | Trend analysis is the point; reproducers *are* tests |
| Packaged installers | 90 days; tags forever | Release provenance |

---

## 14. Coverage

**What we measure:** `cargo-llvm-cov` (an addition to ADR-018's set) for Rust region+line, merged across unit, property and integration runs; Vitest's V8 provider for TS line+branch. **Not measured:** E2E coverage — instrumenting a packaged Electron app produces numbers that are expensive to collect and that nobody should act on. **Also tracked, and more useful than line coverage:** the four §6.4 corpus dimensions, the §4 conformance-vector count, and the number of `INV-nn` invariants with a dedicated property test (target: **all 37**).

| Area | Target | Why |
|---|---|---|
| `core::composite` | **≥ 95% region** | Every branch is a documented formula with a vector; a missed branch is a mode nobody tested |
| `core::tiles` | ≥ 90% | COW, eviction, paging — property tests do most of it; the gap is error paths |
| `core::document` + validation | ≥ 90% | 37 invariants, each provably reachable |
| `core::history` | ≥ 90% | Coalescing and eviction have many reachable branches |
| `psyclone-psd` / `psd-ts` | ≥ 80% | The long tail is tagged blocks we preserve without parsing — deliberately uncovered code that is *correct because it is inert* |
| `core::filters` | ≥ 85% | Kernels are simple; parameter validation is where bugs live |
| `psyclone-wasm` / `-napi` | ≥ 70% | Generated glue; §8's tests cover the behaviour that matters |
| `ui-state`, layout engine, transforms | ≥ 85% | Pure logic. No excuse |
| `@psyclone/ui` components | **≥ 40%** | See below |
| `apps/desktop` main | ≥ 50% | Window/menu lifecycle is mostly Electron's code; E2E covers the rest |

**Why UI coverage is deliberately low.** A component's line coverage measures how many lines a render executed, which correlates poorly with correctness. Pushing `@psyclone/ui` to 80% means hundreds of assertions about markup — tests that break on every visual change, catch approximately no defects, and train the team to update tests reflexively instead of thinking. The UI's real defects are visual and interactional, and §11's human is both cheaper and better at those. The 40% we do have is concentrated in components carrying state machines, and that is the coverage worth having.

> **Explicit policy: no coverage number is a merge gate, no PR is rejected for lowering coverage, and no test may be written to raise a percentage.**

Coverage answers one useful question — *what have we never executed?* An uncovered region in `composite` means a blend branch no vector reaches, which is a real gap. It is valuable **as a pointer to a missing test case** and worthless as a score. The failure mode would be actively harmful here: a coverage gate produces tests that execute code without asserting anything, which is worse than no test because it *reports* confidence it does not have. In a codebase whose defects are numerical, a test that calls `blend()` and asserts nothing is a lie with a green checkmark. Instead: (1) the per-PR report comments **newly-uncovered regions**, not a percentage delta — "these 12 lines you added are never executed" is actionable; (2) a **quarterly review** walks uncovered regions in `psyclone-core` asking *unreachable, deliberately inert, or untested?*, filing issues for the third and adding `// COVERAGE: inert by design (04 §1.2)` to the second; (3) the real gates are the conformance matrix, the corpus ratchet and the invariant-to-property map, which measure whether the *specification* is tested.

---

## 15. Phase-by-phase testing plan

What exists **and is green** at each phase exit. The brief's *instrument from day one* and [`08` B.4](./08-Performance-and-Tech-Decisions.md)'s "all of this is Phase 1, shipped in the same PRs as the subsystems it measures" are why Phase 0 already carries both harnesses.

**Phase 0 — Foundations.** **The golden-image harness** — `psyclone-testkit::golden` with `assert_golden`, the ΔE2000 diff, triptych artefacts, the `case.toml` schema and the §5.2 provenance block — shipping with *three* cases (solid fill, Normal, Multiply): the point is the machinery, not the coverage. **The benchmark harness** — `tools/perf-report run/gate/dashboard`, `bench/history.ndjson`, the counter gate, [`08` B.4.1](./08-Performance-and-Tech-Decisions.md)'s `FrameRecord` ring — with two benchmarks wired: [`00` §6 Phase 0](./00-Vision-and-Scope.md)'s < 2 ms p99 boundary round trip, and cold start. Plus: software rasterizers pinned by image digest in `HARNESS.md`; CI stages 0–2 including `build:xcframework`; the §12.3 determinism lints from the first commit; and [`05` §14.6](./05-Compositing-and-Rendering.md)'s vectors committed with the **dissolve `lowbias32` assertions passing in Rust before a compositor exists**. *Rationale:* both harnesses are cheap with nothing to measure and expensive to add once there is something — a harness added in Phase 2 has no baseline for Phases 0–1, exactly the period when the architecture is set.

**Phase 1 — Core Engine.** The **complete four-oracle conformance runner** (§4) with `PSY_REQUIRE_GPU` set in CI; properties P-1, P-2, P-3, P-6, P-7; goldens for all 27 modes × {opacity 100/50} × {fill 100/50} plus groups, clipping, knockout and pass-through, satisfying [`00` §6 Phase 1](./00-Vision-and-Scope.md)'s ±1/255; all 14 [`08` B.5](./08-Performance-and-Tech-Decisions.md) benchmarks wired and `bench/tile-size-sweep` **run with ADR-013 updated from its result**; the PSD fast tier (~20 files) with the composite comparison per PR; `tools/gen-golden` with its no-`psyclone-core`-dependency check; and the boundary suite including the **memory-epoch regression tests (§8.2)**.

**Phase 2 — Editing MVP.** Tool state-machine tests ([`06`](./06-Tools-Specification.md)) — transitions, modifiers, cancellation; properties P-4, P-5, P-9, P-11; [`00` §6 Phase 2](./00-Vision-and-Scope.md)'s **60-minute scripted fuzz session** as a nightly job; E2E E1–E6 with the flakiness budget and quarantine process live; `cargo-fuzz` targets 1–3 with seeding; the §7.3 layout suite and the no-React-commit-during-a-stroke test; crash-recovery tests (worker kill, journal replay, GPU context loss mid-stroke); and the golden advisory real-GPU nightly with §5.4's escalations.

**Phase 3 — Pro Features.** Layer-style goldens — 10 styles × a 40-case sweep at ±2/255 ([`00` §6 Phase 3](./00-Vision-and-Scope.md)); smart-filter tests (reopen with parameters, reorder, shared filter mask, 12-filter stack); the **descriptor coverage gate at 100% of corpus-observed keys**, which [`07` §13.5](./07-File-Formats.md) makes a Phase-3 ship condition; the corpus at ~120 files with §6.6 tiering in force; the `psd-tools` differential job ([`07` §13.6](./07-File-Formats.md)) nightly; `miri` nightly with the §3.4 `unsafe` policy lint-enforced; and 16-bit added to the conformance and golden matrices (A6 makes it a genuinely different render target).

**Phase 4 — Fidelity (the wedge gate).** The **full 200-file corpus**, blocking for release: 100% preservation byte-identity and zero Photoshop warnings across the 20-file human subset ([`00` §6 Phase 4](./00-Vision-and-Scope.md)); §6.5's four round-trip gates on every file nightly; the published fidelity matrix generated from corpus coverage so it cannot be wrong; PSB to 100 000 px; `fuzz_roundtrip` plus all six targets at 30 min nightly; the private-corpus job; and CMYK read tests behind the ADR-014 patch if it has landed.

**Phase 5 — Performance / iPad.** An **iPad device lab in CI** — the reference iPad as a self-hosted runner running [`03` R3](./03-Architecture-Overview.md)'s 30-minute soak asserting **zero content-process terminations**; memory-ceiling tests under a simulated WKWebView pressure ladder; `bench/cache-thrash` on real hardware ([`08` OQ-08-09](./08-Performance-and-Tech-Decisions.md)); [`00` §6 Phase 5](./00-Vision-and-Scope.md)'s mip assertion (12% zoom costs < 20% of 100%); touch and Pencil E2E on device with §11.3 extended to iPadOS; and 32-bit float in the conformance and golden matrices.

**Phase 6 — Ecosystem.** The **CLI soak** — 500 PSDs processed unattended, zero crashes, bounded memory ceiling ([`00` §6 Phase 6](./00-Vision-and-Scope.md)) — the strongest memory-leak test in the project; script-API sandbox escape tests asserting filesystem and network denial without an explicit capability grant; plugin-registry contract tests ([`03` §11](./03-Architecture-Overview.md)); and an 8-hour automated editing session with memory and handle-count assertions.

---

## 16. Open questions

| ID | Question | Why it is open | Resolve by | Blocking |
|---|---|---|---|---|
| **OQ-10-01** | Amend ADR-018 to make the **pinned software rasterizer** the blocking golden gate, with real GPUs advisory? | §5.4 pulls ADR-018's own "Revisit if" trigger pre-emptively; [`03` §13.2](./03-Architecture-Overview.md) currently makes `test:golden` on GPU-enabled runners blocking. Switching after 300 goldens exist costs a full re-bless | **Phase 0**, before the first golden is blessed | Golden tier |
| **OQ-10-02** | Is lavapipe/WARP/SwiftShader output **stable across runs and image digests** for our kernels? | Assumed, not measured. A rasterizer that is merely *usually* deterministic gives false confidence | Phase 0 spike: 100 runs × 20 goldens each, byte-compared | OQ-10-01 |
| **OQ-10-03** | Do [`08` B.4.6](./08-Performance-and-Tech-Decisions.md)'s 10%/20% bands survive measured runner variance? | [`08` OQ-08-12](./08-Performance-and-Tech-Decisions.md) asks this; §10.2's two-condition gate changes the answer, since the noise term now does the work | Phase 1: 30 no-op runs on the pinned runner | Perf-gate credibility |
| **OQ-10-04** | Does the four-oracle matrix stay green when an ADR-019 **hand-written GLSL override** replaces a `naga` kernel? | ADR-019 permits overrides with a golden test; §4 demands vector-level agreement, which is stricter. If overrides routinely miss `TOL_ABS`, either the tolerance or the override policy is wrong | First override, Phase 1–2 | ADR-019's escape hatch |
| **OQ-10-05** | Can the headless GPU oracles run in the standard CI container, or do they need the self-hosted runner? | lavapipe in a container is straightforward; Dawn's adapter enumeration without `/dev/dri` is **[UNVERIFIED]** | Phase 0 | Stage-2 runtime target |
| **OQ-10-06** | Is `DocumentFingerprint` the right equality for round-trip, and what exactly does it exclude? | Must exclude revision, offsets, compression choices and padding; must include everything semantic. Wrong boundary makes the test useless or permanently red | Phase 1, with the `.psy` writer | P-3, P-10, §6.5 |
| **OQ-10-07** | Does §6.6's fast-tier rule adequately answer [`07` OQ-07-13](./07-File-Formats.md), and is 4 min the right cap? | Proposed here `[INFERRED]`; `07` owns the corpus and must ratify. The sticky-failure rule grows the tier monotonically and will eventually need a pruning policy | Phase 3, with `07` | Corpus CI time |
| **OQ-10-08** | Should the **counter gate** also run on cloud runners for early signal, since it does not measure time? | It would catch algorithmic regressions per PR rather than only on merge, at near-zero cost. Risk: counters that turn out to be environment-sensitive after all | Phase 2, once counters have a track record | No |
| **OQ-10-09** | How do we test the **napi native-addon path** at parity with WASM without doubling every test? | Both compile the same core but the shims differ, and only one runs desktop hot paths (ADR-012). A suite parameterised by binding is the obvious answer; affordability is unestablished | Phase 2 | Native-addon confidence |
| **OQ-10-10** | Is [`05` §11.3](./05-Compositing-and-Rendering.md)'s **0.05% tie-band population limit** measurable reliably at 256×256? | 0.05% of 65 536 px is 32 pixels — small enough that the estimate is noisy. That assertion may need a larger conformance surface | Phase 1 | Output-level rule |
| **OQ-10-11** | Do we need a **visual-regression tier for UI chrome**, or does §11's human pass suffice? | DOM golden testing is solved, but it is also the flakiest tier in most projects, and its defects are the ones humans catch fastest | Phase 3 | No |
| **OQ-10-12** | Retirement policy for **`xfail` entries** whose OQ resolves as "we diverge deliberately"? | §6.3 rightly fails on an unexpected pass, but a permanent correct divergence should become a `skip:` whose retirement condition is "never" — a category `SKIP-REASONS.toml` currently forbids | Phase 4 | Ratchet honesty |
| **OQ-10-13** | **Resolved 2026-08-06.** ~~Does `03` §13.2's "`bench` nightly, non-blocking" or `08` B.4.6's "every merge to main, fails on regression" govern?~~ | [`08` B.4.6](./08-Performance-and-Tech-Decisions.md) governs — `08` owns performance and its version is the stronger gate. [`03` §13.2](./03-Architecture-Overview.md) has been aligned: `bench` runs on **every merge to main** and is **blocking** | Closed — it was a doc fix, not a decision | Perf-gate existence |
| **OQ-10-14** | Are `cargo-fuzz`, `miri`, `cargo-llvm-cov` and `cargo-nextest` acceptable **additions** to ADR-018's set, or must ADR-018 enumerate them? | ADR-018 exists so an agent does not pick a framework per package. These add capability rather than duplicating a choice, but leaving them unnamed invites the drift ADR-018 forbids | Next ADR review | No |

| **OQ-10-15** | Should the conformance oracle keep its own `BlendMode`, or take [`04` §4.5](./04-Document-Model.md)'s canonical `BlendMode([u8;4])` from `psyclone-protocol`? | P0-22 needed a mode identifier before `04` §4.5's type existed, and [CLAUDE.md](../CLAUDE.md) §8 forbids a task inventing a `04` data structure. `crates/psyclone-testkit/src/blend/mod.rs` therefore carries a testkit-local mirror keyed on the same PSD 4CCs, plus [`05` §2.1](./05-Compositing-and-Rendering.md)'s normative permutation index, which the canonical type does not currently expose. Two definitions of "the set of blend modes" is exactly the drift ADR-018 exists to prevent | With P1's protocol work, when `04` §4.5's `BlendMode` lands. The mirror then becomes a `From`/`TryFrom` conversion, and §2.1's permutation index moves to whichever type the shader permutation key reads | ADR-019's permutation key |
| **OQ-10-16** | Where is the canonical `blend-vectors.json`? Three docs name three paths | [`05` §14.6](./05-Compositing-and-Rendering.md) and §4.1 above both say `crates/psyclone-core/tests/data/blend-vectors.json`; §12.1's fixture table routes "Blend vectors JSON" to `crates/*/tests/data/` and reserves `tests/fixtures/` for E2E documents; [`09` §4](./09-Implementation-Roadmap.md)'s **P0-22 row** names `tests/fixtures/blend-vectors.json`. P0-22 shipped at P0-22's path, because it is that task's acceptance criterion and because a path *inside* `psyclone-core` would put the oracle's input in the crate the oracle judges — see `10` §5.2's independence rule and [`09` §5.1](./09-Implementation-Roadmap.md)'s *"the oracle cannot be contaminated by the implementation"*. §4.1 above and `05` §14.6 are now stale on the path | **Phase 0**, alongside OQ-05-17's `tools/gen-blend-vectors`. One path, three doc edits. The file must stay reachable from TypeScript, since §4.1's `Wgsl`/`Glsl` oracles are driven from TS | The four-oracle runner |
| **OQ-10-17** | §4.3 makes `psyclone_core::precision::TOL_ABS` the *"one definition site"* for tolerances, imported by *"both the compositor's debug assertions and the runner"*. The runner may not depend on `psyclone-core` | That module does not exist yet, and `crates/psyclone-testkit` deliberately has no `psyclone-core` dependency — the same independence §5.2 requires of `tools/gen-golden` and `tools/arch-check` enforces. `05` §11.3's table is currently transcribed once, in `psyclone-testkit::blend::OpClass::tol_abs`. When the compositor lands there will be a second site unless one of them re-exports the other, and §4.3 is explicit that *"a tolerance defined twice will diverge"* | **Phase 1**, with the CPU compositor. Either `psyclone-core` depends on nothing and the testkit re-exports from it (constants are not an implementation), or the constants move to `psyclone-protocol`, which both may depend on. Also worth deciding whether `tools/arch-check` should assert `cargo tree -p psyclone-testkit` contains no `psyclone-core`, making the oracle's independence structural rather than prose | §4.3's single-definition-site rule |

**Owned elsewhere, referenced here:** [`07` OQ-07-13](./07-File-Formats.md) (corpus tiering — §6.6 proposes an answer); [`08` OQ-08-12](./08-Performance-and-Tech-Decisions.md) (regression bands — OQ-10-03 refines); [`08` OQ-08-03](./08-Performance-and-Tech-Decisions.md) (GPU timer queries — §10.3 rules no gate may depend on them); [`05` OQ-05-04](./05-Compositing-and-Rendering.md) / [OQ-05-05](./05-Compositing-and-Rendering.md) (Divide and Darker/Lighter Color conventions — carried as flagged/`xfail` vectors); [`05` OQ-05-08](./05-Compositing-and-Rendering.md) (fill-vs-opacity for the Special 8 — corpus files mask those layers until measured).

---

## Conformance checklist for this document

- [ ] The conformance runner executes [`05` §14](./05-Compositing-and-Rendering.md)'s vectors against **four** oracles and asserts the full agreement matrix (§4.1).
- [ ] `PSY_REQUIRE_GPU` is set in every CI job running the conformance suite (§4.2).
- [ ] The dissolve `lowbias32` values are asserted **bit-exactly** in Rust, WGSL and GLSL before any pixel is composited (§4.3).
- [ ] `TOL_ABS` is defined in exactly one place, imported by both the compositor and the tests (§4.3).
- [ ] No golden is blessed without an `origin`, and `human-blessed` carries committed evidence and two approvers (§5.2).
- [ ] `tools/gen-golden` has **no dependency on `psyclone-core`**, CI-enforced (§5.2).
- [ ] Golden gates run on a **pinned** software rasterizer whose image digest is recorded (§5.4) — pending OQ-10-01.
- [ ] An undeclared corpus skip **fails the build**; a declared skip that would now pass also fails (§6.3, [`07` §13.3.1](./07-File-Formats.md)).
- [ ] Round-trip compares the **model** semantically and **preserved blocks** byte-exactly, never the whole file byte-wise (§6.5).
- [ ] The memory-epoch regression suite forces a grow while a lease is open (§8.2, [`03` §6.5](./03-Architecture-Overview.md)).
- [ ] **No E2E test asserts a pixel value** (§9).
- [ ] No CI gate depends on a GPU timer-query value (§10.3, [`08` B.4.4](./08-Performance-and-Tech-Decisions.md)).
- [ ] A perf baseline is never moved without a committed reason, and every `bench/noisy.toml` entry has a live `review_by` (§10.3).
- [ ] No coverage number is a merge gate (§14).
- [ ] Phase 0 ships **both** the golden-image harness and the benchmark harness (§15).
