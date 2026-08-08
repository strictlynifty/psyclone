# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Pattern Overlay scale/angle + pattern_id + font fallback)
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
| **P3-05 Pattern Overlay sample** | scale % / angle° / offset / pattern-α LIVE |
| **P3-05/30 pattern_id** | Explicit SetPaintLayerStyle.pattern_id (prior commit) |
| **P3-16 multi-script fallback** | Core + host stacks + typePreviewFontStack |
| Deploy | https://ps.strictlynifty.xyz |

## Tests

pattern_overlay_* (8) · scale_and_angle_from_preset · exit6 · platform fonts

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packagedGuiKill OPEN
- Pattern Stamp / Content-Aware = Phase 6 · FreeType = ADR-025

## Next unblocked

- Micro polish only; product-complete needs external #1/#6/#9
