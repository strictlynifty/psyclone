# Agent memory (durable across context compaction)

**Update this file whenever a phase wave ships.** Prefer this over chat history.

## Project

- **Repo:** https://github.com/strictlynifty/psyclone.git (`main`)
- **Product:** Psyclone — Electron desktop app (not a public website)
- **Normative:** `docs/_SPINE.md`; task IDs from `09` section 4 only

## Phase status

| Phase | Status |
|---|---|
| 0–1 | Done |
| 2 | Structural + multi-doc tabs + canvas preview + file shell commands |
| 3 | Scaffold/partial table covered (`PHASE3-PROGRESS.md`) |
| 4 | Started: P4-01 OpaqueBlock, P4-16 blending flags |

## What the user can test in the GUI

- **New** document (button or Ctrl+N)
- **+ Layer** / Layer New command
- **Open…** PSD or PNG (structure mirror + coloured layer stack preview)
- Document **tabs** (multi-doc)
- Layers panel visibility + selection
- Tools selection (brush/marquee etc. — stroke path still deepening)
- Core WASM banner in the chip

## Commands

```
# PATH: C:\Users\CW\.local\npm  (pnpm)
# ExecutionPolicy CurrentUser RemoteSigned

pnpm.cmd dev:desktop
cargo test -p psyclone-core --lib
pnpm.cmd exec vitest run
```

## Next work

1. Wire real paint/strokes to core; GPU present of tiles
2. PSD write tag stitch + preserve round-trip corpus
3. Phase 4 preserve/write/invalidation depth
4. Human: signing, lcms2/rustybuzz ADR-025

## Session log

| Date | Topic |
|---|---|
| 2026-08-07 | Phase 3 scaffolds; interactive shell (tabs, New/Open/layers, canvas preview) |
| 2026-08-07 | .psy zip STORE, OpaqueBlock, blending flags, PSD extraTagged stitch |