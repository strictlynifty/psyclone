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
| 3 | Through P3-21 partial (+ text stub); see `PHASE3-PROGRESS.md` |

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

1. Phase 3: P3-15 type (ADR-025 rustybuzz), P3-20 filters, compositor style leaf, P3-27 descriptors
2. Phase 2 depth: StrokeEngine→tools, GPU adjust, .psy zip, multi-doc tabs
3. Human-only: signing certs (P2-39), pinned GPU benches, zune-jpeg/lcms2

## Session log (recent)

| Date | Commits (topic) |
|---|---|
| 2026-08-07 | Phase 1 complete wave; Phase 2 shell/filters/brush/select/file format waves |
| 2026-08-07 | 5202207 Phase 2 depth wave; Phase 3 P3-01 start |

| 2026-08-07 | Phase 3 P3-01…P3-14 + apply + P3-19 partial |
| 2026-08-07 | cee0cab/follow-on: P3-20 kernels, P3-21 select, P3-15 text stub |
