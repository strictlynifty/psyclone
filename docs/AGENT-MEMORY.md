# Agent memory (durable across context compaction)

**Update this file whenever a phase wave ships.** Prefer this over chat history.

## Project

- **Repo:** https://github.com/strictlynifty/psyclone.git (`main`)
- **Product:** Psyclone — non-destructive raster editor; Rust core + TS UI; WebGPU/WebGL2
- **Normative:** `docs/_SPINE.md` wins all conflicts; task IDs only from `09` §4 (`P<phase>-<nn>`)

## Phase status (summary)

| Phase | Status |
|---|---|
| 0 | Done (foundations) |
| 1 | Done skeleton-or-better (P1-01…39); see `PHASE1-PROGRESS.md` |
| 2 | Structural pass largely complete; see `PHASE2-PROGRESS.md` |
| 3 | P3-01…P3-11 core wave done; see `PHASE3-PROGRESS.md` |

## Critical path already built

tiles COW → document tree → CPU blend (27 modes) → GPU backends → buildElements → history/apply → PSD r/w tier2 → AppShell two-column → brush spacing residual → filters/adjust LUTs

## Hard rules (do not re-litigate)

- Tiled storage; tileSize per-store 64/128/256/512; atlas 512 fixed
- No unwrap in non-test core; BudgetExceeded is Err
- React owns zero pixels
- WGSL hand-written only; GLSL generated/committed
- No new deps without ADR-025

## Commands

```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
pnpm exec vitest run
node tests/fidelity/run.mjs
```

## Next work (ordered)

1. Phase 3 continue: P3-12 pen UI, P3-13 shapes, P3-14 path↔selection, P3-15 type (rustybuzz — ADR-025), wire styles into compositor leaf
2. P3-07 UI Layer Style dialog; P3-19/20 remaining filters/adjustments
3. Phase 2 depth: StrokeEngine→tools, GPU adjust present, .psy zip, multi-doc tabs
4. Human-only: signing certs (P2-39), pinned GPU benches, zune-jpeg/lcms2 deps

## Session log (recent)

| Date | Commits (topic) |
|---|---|
| 2026-08-07 | Phase 1 complete wave; Phase 2 shell/filters/brush/select/file format waves |
| 2026-08-07 | 5202207 Phase 2 depth wave; Phase 3 P3-01 start |
