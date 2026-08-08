# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (A6 present + multi-OS ICC + paint actions)
**Tip:** *(pin after commit)* · branch `main`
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

## This batch

| Piece | Status |
|-------|--------|
| **A6 present bitDepth** | `setPresentDocBitDepth` + labels + clear-graph format; Image Mode syncs |
| **P5-11 multi-OS ICC** | Win ICM · macOS ColorSync · Linux X11 `_ICC_PROFILE` |
| **play_action_with_paint** | applyFilter/galleryFilter on PaintWorkspace |
| **P5-09 paint U16** | convert + stamp/load (`228f0dd`) |
| **P6-17 / P5-08 / P6-16 / P6-19** | prior LIVE |

## Tests

presentBitDepth · play_with_paint · napi display_profile · convert U16 (prior)

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | Desktop + Proxy + multi-OS ICC + U16 paint + A6 present labels | B.1 hard **GAP** |
| **6** | Actions+paint filter play · Liquify/Blur/soft-proof; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. GPU colour-target IR for true 16-bit composite (labels track A6; full IR residual)
2. paintStroke action dab wire-up in play_action_with_paint
3. .psy / package_paint_workspace persist working_depth
4. F32 paint host (Phase 6)

external **#1/#6/#9**; iPad packaging (human/macOS)
