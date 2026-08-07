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
| 3+ | Not started |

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

1. Finish Phase 2 depth: wire StrokeEngine to paint tools, GPU adjust present path, .psy zip archive, multi-doc tabs
2. Phase 3: P3-01 layer styles (`09` §4)
3. Human-only: signing certs, pinned GPU benches

## Session log (recent)

| Date | Commits (topic) |
|---|---|
| 2026-08-07 | Phase 1 complete wave; Phase 2 shell/filters/brush/select/file format waves |