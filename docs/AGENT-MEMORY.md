# Agent memory â€” durable handoff (read first every session)

**Last updated:** 2026-08-08 (wand contiguous Â· freehand lasso Â· eyedropper Â· marquee Â· zoom Â· colour-range Â· Move)
**Tip:** `df04523` Â· branch `main`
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

## This batch (2026-08-08 session)

| Piece | Status |
|-------|--------|
| Magic Wand Contiguous toggle | LIVE |
| Lasso freehand drag + polygonal click + Backspace | LIVE |
| Eyedropper Sample Size 1/3/5/11/31 average | LIVE + vitest |
| Marquee/Ellipse Shift 1:1 + Alt from centre | LIVE + vitest |
| Zoom marquee drag + dbl-click Fit (Hand/Zoom) | LIVE + vitest |
| Colour Range chebyshev + FÂ·255/200 ramp (`06` Â§3.8) | LIVE + cargo tests |
| Move auto-select AABB + Auto-Select checkbox | LIVE + vitest |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens Â· #6 3-OS glyphs Â· #9 packagedGuiKill OPEN

## Tests
sampleAverage Â· marqueeRect Â· viewCommands Â· hitTestLayer Â· colour_range*

## Next unblocked UI depth (candidates)
- Colour Range multi-sample +/âˆ’ / presets (P3-21 deepen)
- Channels panel polish (P3-24)
- Bucket Contiguous if missing
