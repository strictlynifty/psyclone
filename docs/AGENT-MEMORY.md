# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (marquee Shift/Alt · zoom marquee · colour-range §3.8 · Move auto-select)
**Tip:** _(update after push)_ · branch `main`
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
(UI-only: skip wasm if unchanged.)

---

## This batch

| Piece | Status |
|-------|--------|
| Marquee/Ellipse Shift 1:1 + Alt from centre | LIVE + vitest |
| Zoom marquee drag + dbl-click Fit (Hand/Zoom) | LIVE + vitest |
| Colour Range chebyshev + F·255/200 ramp (`06` §3.8) | LIVE + cargo tests |
| Move auto-select AABB + Auto-Select options checkbox | LIVE + vitest |
| Brush Shift+click · recent FG · Crop · Navigator · Info | LIVE |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
marqueeRect · viewCommands · hitTestLayer · colour_range* · prior green

## Next unblocked UI depth (candidates)
- Colour Range multi-sample +/− / presets (P3-21 deepen)
- Eyedropper sample size / current layer
- Lasso Shift freehand-close polish
- Channels panel polish (P3-24)
