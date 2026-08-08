# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (multi-column dock · warp H/V · style manifest)
**Tip:** *(pending multi-column)* · branch `main`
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
| **P3-25 columns** | multi-column left/right + 24 px column-edge drop LIVE |
| **P3-18 warp** | H/V distortion + Options bend LIVE |
| **P3-17 delete** | grapheme/Segmenter Backspace·Delete |
| **Exit #1 tooling** | `manifest-candidates.mjs` + 40-case checksums |
| Deploy | https://ps.strictlynifty.xyz |

## Tests

dockDrop column-split · placePanelInNewColumn · typeCaret grapheme · textWarp H/V

## Exit honesty

Product-complete Phase 3: **NO** — remaining blockers are **external**:
- #1 PS style goldens (`PSYCLONE_STYLE_GOLDENS`, never self-bless) — candidates+manifest ready
- #6 3-OS glyph render proof
- #9 packaged Electron taskkill
- Pattern Stamp / Content-Aware = Phase 6 · FreeType = ADR-025 · MissingFonts = P4-13

Dock `02` §3.3 p1–p5 + p6/p8 largely covered.

## Next unblocked

external **#1/#6/#9** only for product-complete
