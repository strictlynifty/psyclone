# Phase 1 progress — agent handoff

> **Purpose:** Survive context-window condensation. Resume from this file + `CLAUDE.md` +
> `docs/_SPINE.md` without re-deriving chat history.
>
> **Authority:** Task IDs live in `09` §4. This file + `CHANGELOG.md` record what shipped.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · branch `main`  
**Critical path:** tile store (P1-01…05) → document tree (P1-07/08) → buildElements
(P1-15) → clipping (P1-16) → conformance (P1-33)

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
P1-01…P1-06 DONE (tile stack through FixedBuffer + Scratch trait).
Next on critical path: P1-07 document tree (04 §3, §10).
Oracle: crates/psyclone-testkit — never self-bless.
tileSize per-store; no bare 128; no unwrap in non-test core; React owns no pixels.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

---

## 2. Status board

| ID | Status | Notes |
|---|---|---|
| P1-01 | **DONE** | `store.rs` sparsity, Solid, read, try_compact, exact_bounds |
| P1-02 | **DONE** | `cow.rs` snapshot/restore |
| P1-03 | **DONE** | `mip.rs` lazy pyramid |
| P1-04 | **DONE** | `cache.rs` LRU + BudgetExceeded |
| P1-05 | **DONE** | `scratch.rs` trait + MemoryScratch (OPFS/Node later) |
| P1-06 | **DONE** | `fixed.rs` FixedBuffer |
| **P1-07** | **NEXT** | Document tree, LayerArena, ULID, invariants |
| P1-08 | blocked on P1-07 | BlendParams types |
| P1-09+ | later | GPU, compositor, PSD… |

### Locked decisions

**P1-04:** resident counts unique Arc once; pin exempts eviction; sharding deferred
(single map; wasm/headless single-threaded).  
**P1-05:** MemoryScratch only in core; durable adapters are platform-package work.  
**P1-01…03:** see earlier CHANGELOG entries.

---

## 3. Session log

| Date | Work | Result |
|---|---|---|
| 2026-08-06 | P1-01 + git remote | `8220ee7` |
| 2026-08-06/07 | P1-02 + handoff | `b23619d` |
| 2026-08-07 | P1-03 | `d9ce70c` |
| 2026-08-07 | P1-04, P1-05, P1-06 | this commit |

---

## 4. Next: P1-07 checklist

**TASK:** Document tree, `LayerArena`, `ExternalLayerId` ULIDs, revision counter,
invariants + validator  
**Deliverable:** `crates/psyclone-core/src/document/`  
**Spec:** `04` §3, §10; ADR-029/030/031  
**Depends on:** P0-04 (done)

Must land: LayerArena with ULID identity (not arena indices on the wire), fractional
index sibling order, revision counter, `validateDocument()` for §10 invariants,
hard DocTree/PixelStore separation (tiles only via TileStoreId).

Then CHANGELOG, update this file, four gates, commit.

---

## 5. Escalations

None live.