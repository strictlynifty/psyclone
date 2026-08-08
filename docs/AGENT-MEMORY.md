# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (A6 composite RT + .psy depth + paintStroke dabs)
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
| **A6 composite RT** | Live RT at A6 format; recreate on bitDepth; WebGL2 float texImage2D |
| **.psy working_depth** | package/import bitDepth + store depth U16 round-trip |
| **paintStroke dabs** | `play_action_with_paint` stamps params.dabs |
| **Prior tip** | `ff12aa1` A6 labels + multi-OS ICC + filter play |

## Tests

presentBitDepth · play_with_paint_stamps · paint_workspace_preserves_u16 · prior

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | Desktop + Proxy + multi-OS ICC + U16 paint + A6 RT alloc | B.1 hard **GAP** |
| **6** | Actions paint filter+stroke play · Liquify/Blur/soft-proof; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full GPU composite IR (blend passes into A6 RT; still clear-only exercise)
2. liquifyCommit mesh wire in play_action_with_paint
3. F32 paint host (Phase 6 residual)
4. Record paintStroke dabs from live UI into Actions panel

external **#1/#6/#9**; iPad packaging (human/macOS)
