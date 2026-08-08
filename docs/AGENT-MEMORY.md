# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (multi-doc paint · Apply Image · density)
**Tip:** `8527ffb` · branch `main`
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
| Multi-doc tab paint swap (`.psy` cache) + Image ▸ Duplicate | LIVE + vitest |
| Image ▸ Apply Image + Calculations | LIVE + vitest |
| UI density + SetPaintUndoMax + Split/Merge Channels | LIVE (prior) |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
applyImage · channelOps · applyChromePrefs · prefs · history max_entries

## Next unblocked
- Phase 3 exit external blockers (#1 PS goldens, #6 3-OS glyphs, #9 packagedGuiKill)
- Multi-doc: re-mirror layer structure after ImportPsy if host ids diverge
- Remaining inventory polish (P3-20 filters depth, full multi-doc guide isolation)
