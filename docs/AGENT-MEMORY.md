# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Move auto-select · hitTestLayer)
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
| Move auto-select (AABB topmost under cursor) | LIVE + vitest |
| dragLayerId pins gesture layer (no mid-drag tear-down) | LIVE |
| Brush Shift+click straight line | LIVE + vitest |
| Recent FG colour swatches (options bar) | LIVE + vitest |
| Crop · Navigator · Info · Space Hand · tool keys | LIVE |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN

## Tests
hitTestLayer · strokeLine · recentColors · navigatorMath · prior green

## Next unblocked UI depth (candidates)
- Move Auto-Select checkbox (toggle; currently always-on)
- Zoom marquee-drag to fit rect
- Channels panel (P3-24)
- Colour Range dialog (P3-21)
- Double-click Hand → fit on screen
