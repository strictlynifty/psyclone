# Phase 1 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md`. Task IDs: `09` §4.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Critical path:** tile store ✓ → document tree ✓ → **compositor (P1-14/15…)** →
conformance (P1-33)

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
DONE: P1-01…P1-08 (tiles + document + blend types).
NEXT critical path: P1-14 CPU composite (05 §11) then P1-15 buildElements.
Also unblocked: P1-09 GpuBackend (TS), P1-27 selection model, P1-36 frac (protocol done).
Oracle: crates/psyclone-testkit — never self-bless.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

---

## 2. Status board (P1-01…P1-39)

| ID | Status | Notes |
|---|---|---|
| P1-01…06 | **DONE** | Full tile stack |
| P1-07 | **DONE** | Document, LayerArena, tree, validate |
| P1-08 | **DONE** | BlendMode 4CC, BlendParams, BlendIf, Knockout |
| P1-09 | pending | GpuBackend WebGPU |
| P1-10 | blocked P1-09 | WebGL2 |
| P1-11 | blocked P1-09 | Atlas |
| P1-12 | blocked P1-11 | WGSL composite kernel |
| P1-13 | blocked P1-12 | shader-gen |
| **P1-14** | **NEXT** (Rust) | CPU composite fallback |
| P1-15 | blocked P1-08+12 | buildElements / groups |
| P1-16…20 | later | clipping, alpha, dirty, depth, IR |
| P1-21 | blocked P1-02+07 | HistoryLog |
| P1-22…26 | later | viewport, tools, overlays |
| P1-27 | unblocked | Selection mask model |
| P1-28…32 | later | PSD/PNG/JPEG/open |
| P1-33 | blocked compositor | Conformance |
| P1-34…35 | later | context loss, benches |
| P1-36 | partial | Frac in protocol (P0-30); doc integration done via position |
| P1-37 | blocked P1-07 | Command lowering |
| P1-38 | blocked P1-37+21 | Patch feed |
| P1-39 | blocked P1-07+02 | DocTree/PixelStore test |

### Honest scope note

Phase 1 is ~200 estimated days. GPU + full 27-mode compositor + PSD Tier 2 cannot
finish in one session. Tile + document foundations are solid; next effort is the
**Rust CPU compositor (P1-14)** against the existing oracle, then GPU (P1-09+).

---

## 3. Session log

| Date | Work | Commit |
|---|---|---|
| 2026-08-06 | P1-01 | `8220ee7` |
| 2026-08-06/07 | P1-02 | `b23619d` |
| 2026-08-07 | P1-03 | `d9ce70c` |
| 2026-08-07 | P1-04/05/06 | `5ad0fbc` |
| 2026-08-07 | P1-07/08 | this commit |

---

## 4. Next checklist — P1-14

**CPU fallback composite** — `crates/psyclone-core/src/composite/cpu.rs`  
Spec: `05` §2, §11. Verify against `psyclone-testkit` oracle, never own output.

---

## 5. Escalations

None.