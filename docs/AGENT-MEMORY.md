# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P3-16 cluster fallback · P3-18 warp expand)
**Tip:** *(pending)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off). Large batches preferred.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm[:fast]` → `@psyclone/web` build → `node tools/web-deploy.mjs`
pnpm path: `%LOCALAPPDATA%\pnpm\.tools\pnpm\10.28.0\bin\pnpm.CMD`

---

## This batch (large)

| Piece | Status |
|-------|--------|
| **P3-16 fallback** | LIVE itemize + notdef walk + original family preserved + wasm resolve |
| **P3-18 warp** | Expanded style set + 2D displacement pad |
| **Prior** | P3-02 dirty expand · P3-31 Rasterize Layer Style · Pattern Overlay |
| Deploy | https://ps.strictlynifty.xyz |

## Tests

text::fallback (itemize/notdef/original family) · shape_with_fallback · fontFallback · textWarp

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN
- Pattern Stamp / Content-Aware = Phase 6 · FreeType = ADR-025

## Next unblocked

P3-25 docking (L, chrome/demotable) · more type polish · heal/EDT UI tests
External #1/#6/#9 still block product-complete claim.
