# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (prefs + SetPaintUndoMax)
**Tip:** _(pin after push)_ · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm` → web build → `node tools/web-deploy.mjs`

---

## This batch

| Piece | Status |
|-------|--------|
| Preferences dock + brightness rungs + persist | LIVE + vitest |
| historyStates → SetPaintUndoMax (wasm) + HistoryLog max_entries | LIVE |
| Colour Sampler tool · max 10 · Guides From Shape | LIVE (prior) |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
applyChromePrefs · prefs · history max_entries · colorSamplers · guidesFromBounds

## Next unblocked
- Phase 3 exit external blockers
- Remaining inventory polish (channels/tools/UI depth)
