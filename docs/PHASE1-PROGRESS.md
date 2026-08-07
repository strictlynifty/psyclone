# Phase 1 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md`. Task IDs: `09` §4.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Critical path:** tiles ✓ → document ✓ → **CPU composite ✓** → groups/clip (P1-15/16)
→ GPU (P1-09+) → fidelity (P1-33)

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
DONE: P1-01…P1-08, P1-14 (CPU blend + composite vs table vectors).
NEXT: P1-15 buildElements is blocked on P1-12 (GPU kernel); unblocked work:
  P1-27 selection model, P1-21 history (needs more), P1-09 GpuBackend,
  or P1-17 alpha chain pure math, P1-37 apply/lowering.
Oracle independence holds: core never depends on testkit.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

---

## 2. Status (summary)

| Block | Status |
|---|---|
| P1-01…06 tiles | **DONE** |
| P1-07/08 document + blend types | **DONE** |
| **P1-14 CPU composite** | **DONE** — table vectors green |
| P1-09…13 GPU | pending |
| P1-15…20 graph/clip/dirty | pending (need kernel for full GPU path; CPU can start graph later) |
| P1-21 history | pending |
| P1-22…33 UI/PSD/fidelity | pending |
| P1-36…39 collab shape | partial / pending |

### P1-14 decisions

1. Production code is a **fresh transcription** of `05` §2 — no `psyclone-testkit` dep.
2. Conformance uses the **Table** oracle (`blend-vectors.json`) at `EPS_TABLE = 5e-7`.
3. `composite_rgba8` for 8-bit gamma-encoded path (Spine C8).
4. Pass/Dissolve have no `B`; dissolve noise is separate (OQ-05-06).

---

## 3. Session log

| Date | Work | Commit |
|---|---|---|
| 2026-08-06…07 | P1-01…08 | through `9cc0001` |
| 2026-08-07 | **P1-14** | this commit |

---

## 4. Suggested next tasks (pick one)

1. **P1-09** — `GpuBackend` interface + WebGPU (`05` §9.1) — long but on critical path for GPU demo.
2. **P1-27** — selection mask as TileStore (`06` §3.1) — unblocked, pure Rust.
3. **P1-21** — HistoryLog with TileSnapshot (`03` §9) — unblocked by P1-02+07.
4. **P1-37** — `apply(doc, cmd) -> Vec<Patch>` (`03` §6.3, ADR-032).

---

## 5. Escalations

None.