# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Diffusion heal · P3-21 Grow/Feather un-alias)
**Tip:** `0f408a2` · branch `main`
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
| **P3-26 journal all paints** | `recordPaintMutation` via submitPaint; visibility checkpoint |
| **P3-22 Diffusion 1–7** | LIVE on Spot/Heal/Patch (BC smooth σ≈d/2); options bars |
| **P3-21 Grow ≠ Expand** | Contiguous colour grow vs morph dilate |
| **P3-21 Feather ≠ Smooth** | Gaussian-ish feather (fractional) vs majority Smooth |
| Patch tool / Shift+J (prior) | LIVE |

## Tests

`paint::heal` (14) · `select::advanced` (22) · `patch_selection_*` (4)

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS style goldens (never self-bless)
- #6 3-OS glyph render proof
- #9 packaged Electron taskkill / packagedGuiKill

## Next unblocked (large)

- Crash journal from heal/clone/filter paths (P3-26 depth, no packaged kill)
- Type Convert→real contour without FreeType (selection_to_path)
- Channels multi-tab split
- Content-Aware = Phase 6; FreeType outline = ADR-025
