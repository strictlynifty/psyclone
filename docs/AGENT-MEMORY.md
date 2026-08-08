# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Actions auto-record + wasm playAction)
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
| **Actions auto-record** | visibility / filter / liquify while recording |
| **wasm playAction** | `psy_play_action` + CoreClient + `corePlayAction` |
| **Prior** | `dc037c4` Actions panel + liquify mesh play |

## Tests

play_with_paint_* · actionsSession · wasm build green

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | Desktop + Proxy + multi-OS ICC + U16 paint + A6 RT alloc | B.1 hard **GAP** |
| **6** | Actions UI+wasm play · filter/stroke/liquify · Liquify/Blur/soft-proof; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full GPU composite IR (blend passes into A6 RT; still clear-only exercise)
2. Auto-record paintStroke dab arrays from live strokes
3. F32 paint host (Phase 6 residual)

external **#1/#6/#9**; iPad packaging (human/macOS)
