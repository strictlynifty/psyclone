# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Pattern Overlay pattern_id · multi-script font fallback)
**Tip:** *(pending commit)* · branch `main`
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
| **P3-05/30 Pattern Overlay id** | LIVE `SetPaintLayerStyle.pattern_id` + UI resolve; explicit ≠ last |
| **P3-16 multi-script fallback** | Core policy + host CSS stacks + typePreviewFontStack on type/glyphInk |
| **P3-02 style dirty** | Full-canvas dirty on style apply for exterior effects |
| Deploy | https://ps.strictlynifty.xyz (this wave) |

## Tests

pattern_overlay_binds_explicit · exit6 policy · platform fonts · typeTool · glyphInk suite shape

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN
- Pattern Stamp / Content-Aware = Phase 6 · FreeType = ADR-025

## Next unblocked

- Micro polish only; product-complete needs external #1/#6/#9
