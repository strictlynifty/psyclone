# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P3-02 dirty expand · P3-31 Rasterize Layer Style)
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
| **P3-02 dirty expand** | LIVE style write-expand + bias on last_dirty; style_expand_pad on WorkspaceInfo |
| **P3-31 Rasterize Layer Style** | Menu + core bake+clear; plan warnings |
| **P3-05 Pattern/Gradient** | scale/angle/pattern_id (prior) |
| Deploy | https://ps.strictlynifty.xyz |

## Tests

last_dirty_expands_for_drop_shadow · expand_rect_effect_bias · rasterize_layer_style_bakes · rasterizePlan layerStyle

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN
- Pattern Stamp / Content-Aware = Phase 6 · FreeType = ADR-025

## Next unblocked

Scout order: P3-16 cluster fallback (M–L) · warp residual · docking P3-25 (chrome, demotable)
External #1/#6/#9 still block product-complete claim.
