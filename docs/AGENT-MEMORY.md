# Agent memory (durable across context compaction)

**Update this file whenever a phase wave ships.** Prefer this over chat history.

## Project

- **Repo:** https://github.com/strictlynifty/psyclone.git (`main`)
- **Product:** Psyclone — non-destructive raster editor; Rust core + TS UI; WebGPU/WebGL2
- **Normative:** `docs/_SPINE.md` wins; task IDs only from `09` section 4

## Phase status

| Phase | Status |
|---|---|
| 0–1 | Done |
| 2 | Structural largely complete (`PHASE2-PROGRESS.md`) |
| 3 | P3-01…P3-31 scaffolds/partials (`PHASE3-PROGRESS.md`) |

## Critical path

tiles → document → blend → GPU → history → PSD tier1–3 → styles → SO → path → heal →
journal → CMM bookkeeping → pattern store → codecs (PNG/TIFF)

## Hard rules

- Tiled storage; tileSize per-store; atlas 512
- No unwrap in non-test core; React owns zero pixels
- No new deps without ADR-025

## Commands

```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/psd-corpus/harvest.mjs
```

## Next work

1. Depth: PSD tag stitch into layer extra, GPU style leaf, path difference, type+rustybuzz
2. Phase 2: .psy zip packaging, multi-doc WebContentsView, StrokeEngine→tools
3. Human: signing certs, GPU benches, zune-jpeg/lcms2 deps

## Session log

| Date | Topic |
|---|---|
| 2026-08-07 | Phase 3 through P3-31 wave (tier3, CMM, codecs, type UI, path SH clip) |