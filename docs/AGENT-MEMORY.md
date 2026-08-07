# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Product: Electron desktop editor (not a website)
- Normative: `docs/_SPINE.md`; task IDs from `09` only

## Phase status
| Phase | Status |
|---|---|
| 0–1 | Done |
| 2 | Shell interactive + multi-doc + **brush paint on local surfaces** |
| 3 | Scaffolds/partials covered |
| 4 | P4-01 preserve, P4-05 attach, P4-16 flags, P4-17 knockout, P4-18 Blend If |

## Core paint path
- `paint/stamp.rs` — dab stamp into TileStore + flatten ROI
- `composite/flatten.rs` — multi-layer CPU flatten for present/export
- UI: `viewport/paintSurface.ts` + `usePaintTool.ts` (buffers outside Zustand)

## Next
1. Bind paint stamps through WASM command path to TileStore
2. GPU present of flattened/tile atlas
3. P4-02/03 full opaque read/write dispatch; corpus
4. Human: signing, ADR-025 deps

## Commands
```
pnpm dev:desktop
cargo test -p psyclone-core --lib
pnpm exec vitest run packages/ui-state packages/ui
```

## Session
| Date | Topic |
|---|---|
| 2026-08-07 | Paint stamp + CPU flatten + Blend If/knockout + UI brush strokes |