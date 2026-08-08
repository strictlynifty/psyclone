# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Color/Swatches · Filter Gallery · History labels · kill-e2e)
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

## This batch (large)

| Piece | Status |
|-------|--------|
| Color / Swatches panel (persist, recent, FG/BG) | LIVE + vitest |
| Filter Gallery dialog (Filter ▸) | LIVE + vitest |
| History paint-state labels + list | LIVE + vitest |
| Prefs General/Interface/Performance anchors | LIVE |
| kill-e2e `--checklist` / `--assert-journal` | LIVE (GUI kill still OPEN) |
| Prior: GIF, Purge, Clone Source, Place, multi-doc… | LIVE |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
swatches · paintUndoLabels · filterGallery · gifEncode · electron-kill-e2e

## Next unblocked
- #1 needs external PSYCLONE_STYLE_GOLDENS (never self-bless)
- #9 needs display + packaged GUI taskkill automation
- #6 needs macOS/Linux glyph proof
