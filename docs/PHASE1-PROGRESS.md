# Phase 1 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md`. Task IDs: `09` §4.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Critical path:** tiles ✓ → document ✓ → CPU composite ✓ → graph/clip/alpha/dirty ✓  
→ GPU backends ✓ → fidelity (P1-33) still open

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
DONE: P1-01…P1-21 (core path), P1-27, P1-36…P1-39 (collab shape), P1-09…13 GPU stack, P1-19 targets, P1-20 IR stub.
NEXT: P1-22 ViewportHost/PresentPipeline, P1-23 view model, P1-24 tool framework,
  P1-28…33 PSD/codecs/fidelity, P1-34 recover, P1-35 bench lock ADR-013.
Oracle independence holds: core never depends on testkit.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

---

## 2. Status (summary)

| Block | Status |
|---|---|
| P1-01…06 tiles | **DONE** |
| P1-07/08 document + blend types | **DONE** |
| P1-14 CPU composite | **DONE** — table vectors green |
| P1-09 GpuBackend + WebGPU | **DONE** (headless-safe; device path when GPU present) |
| P1-10 WebGL2 + degradation table | **DONE** |
| P1-11 Atlas allocator | **DONE** — tileSize-driven, never hard-coded 4×4 |
| P1-12 composite.wgsl | **DONE** — 05 §10.2 source of truth |
| P1-13 shader-gen | **DONE** — validates WGSL + committed GLSL + permutations |
| P1-15 buildElements | **DONE** — pass-through splice, clipped runs, isolated groups |
| P1-16 clipping / clbl | **DONE** — plan + expand clbl OFF |
| P1-17 alpha chain | **DONE** — shape × opacity × blendIf |
| P1-18 dirty + above/below cache | **DONE** |
| P1-19 depth-dependent targets | **DONE** |
| P1-20 render IR TS surface | **DONE** (stub + size helpers; full codec later) |
| P1-21 HistoryLog | **DONE** — COW snapshots, coalesce, budget eviction |
| P1-27 SelectionState mask model | **DONE** |
| P1-36 frac integration | **DONE** — jitter + rebalance patches |
| P1-37 apply/lowering | **DONE** — Phase 1 Command variants lower to Patch |
| P1-38 change feed builder | **DONE** (protocol notification shape) |
| P1-39 doctree separation test | **DONE** |
| P1-22…26 UI viewport/tools | pending |
| P1-28…33 PSD/fidelity | pending |
| P1-34/35 recover + bench | pending |

### Decisions this wave

1. GPU backends are headless-safe: no device → `isLost()` true; resource ops throw clearly.
2. Atlas `tileSize` is constructor-injected from the TileStore (A1); page size fixed 512.
3. `shader-gen` does not require `naga` CLI; validates structure + committed GLSL (ADR-019).
4. `Command` gained Phase 1 structural/property variants; still `#[non_exhaustive]`.
5. Oracle independence unchanged for blend.

---

## 3. Session log

| Date | Work | Notes |
|---|---|---|
| 2026-08-06…07 | P1-01…08 | tiles + document |
| 2026-08-07 | P1-14 | CPU composite |
| 2026-08-07 | P1-09…13,15…21,27,36…39 | GPU stack + graph + history + collab shape |

---

## 4. Suggested next tasks (in order)

1. **P1-22** — PresentPipeline + ViewportHost  
2. **P1-23** — viewport zoom/pan/mip selection  
3. **P1-24/25/26** — tool framework, move/hand/zoom, overlay  
4. **P1-28…33** — PSD tiers + fidelity harness  
5. **P1-34/35** — context loss recovery + B.5 benches / ADR-013 lock  

---

## 5. Escalations

None.