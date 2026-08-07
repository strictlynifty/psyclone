# Agent memory (durable across context compaction)

**Update this file whenever a phase wave ships.** Prefer this over chat history.

## Project

- **Repo:** https://github.com/strictlynifty/psyclone.git (`main`)
- **Product:** Psyclone — non-destructive raster editor; Rust core + TS UI; WebGPU/WebGL2
- **Normative:** `docs/_SPINE.md` wins all conflicts; task IDs only from `09` section 4 (`P<phase>-<nn>`)

## Phase status (summary)

| Phase | Status |
|---|---|
| 0 | Done (foundations) |
| 1 | Done skeleton-or-better (P1-01…39); see `PHASE1-PROGRESS.md` |
| 2 | Structural pass largely complete; see `PHASE2-PROGRESS.md` |
| 3 | Through P3-31 core scaffolds; see `PHASE3-PROGRESS.md` |

## Critical path already built

tiles COW → document tree → CPU blend → GPU backends → history/apply → PSD r/w tier2 →
layer styles (CPU apply + leaf wire) → smart objects → path/shape → heal → crash journal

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
node tools/psd-corpus/harvest.mjs
```

## Next work (ordered)

1. Phase 3 depth: GPU style leaf, PSD tier3 (P3-28/29), type+rustybuzz (ADR-025), lcms2 (P3-23)
2. Phase 2 depth: StrokeEngine→tools, GPU adjust present, .psy zip, multi-doc tabs
3. Human-only: signing certs (P2-39), pinned GPU benches, zune-jpeg/lcms2 deps

## Session log (recent)

| Date | Commits (topic) |
|---|---|
| 2026-08-07 | Phase 1–2 waves; Phase 3 P3-01…P3-21 |
| 2026-08-07 | P3-22 heal, P3-26 journal/snapshots, P3-27 descriptor, P3-31 rasterize, leaf styles |