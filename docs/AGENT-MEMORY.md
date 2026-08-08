# Agent memory â€” durable handoff (read first every session)

**Last updated:** 2026-08-08 (Colour Range multi/presets Â· Bucket Contiguous Â· prior tools)
**Tip:** `45dbe2c` Â· branch `main`
**Contract:** README Â· _SPINE Â· CLAUDE.md Â· mockup/ Â· task IDs from docs/09 Â§4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only â€” never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** Â· `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm` â†’ web build â†’ `node tools/web-deploy.mjs`
(UI-only: skip wasm if unchanged.)

---

## This batch

| Piece | Status |
|-------|--------|
| Colour Range multi-sample + invert + 10 presets (`06` Â§3.8) | LIVE + cargo/vitest |
| Select â–¸ Color Range Preset menu Â· Add FG Sample | LIVE |
| Paint Bucket Contiguous (global fill when off) | LIVE |
| Wand Contiguous Â· freehand lasso Â· eyedropper sample Â· marquee Â· zoom Â· Move | LIVE (prior) |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens Â· #6 3-OS glyphs Â· #9 packagedGuiKill OPEN

## Tests
colour_range* Â· flood_fill Â· colourRangePresets Â· sampleAverage Â· prior green

## Next unblocked UI depth (candidates)
- Colour Range localized clusters (optional)
- Channels panel polish (P3-24)
- Colour Range live preview dialog (chrome)
