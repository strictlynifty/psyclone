# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (type advance wrap + live preview cache)
**Tip:** `0b20474` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off). Large batches preferred.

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
| **P3-15** psy_shape_text + host font → rustybuzz | LIVE |
| wrapTextWithAdvances / estimateTypeBoxResolved | LIVE |
| Live preview wrap cache (async advances, re-paint) | LIVE |
| Commit wrap uses advances; re-edit clear uses estimate | LIVE |
| Full multi-adjust + multi-param filter dialogs | LIVE |
| **P3-22** Poisson heal | LIVE |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
textLayout wrap/advances · typeTool · wasm shape_text

## Next unblocked (large)
- Outline raster when FreeType-class admitted
- #1/#6/#9 external
