# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Actions play paint dual-write blend)
**e141dc3:** e141dc3 · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  
**Human blockers:** [`docs/human-required.md`](human-required.md)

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

## This session (landed)

| Commit | Piece |
|--------|--------|
| e141dc3 | **play_action_with_paint** dual-writes opacity/fill/blend/clip to paint |
| `872379f` | Menu fill opacity + cycle blend host record fallbacks |
| `21d2349` | setLayerClipping record+play |
| `a542591` | setLayerFillOpacity record+play |

## Tests

play_with_paint_dual_writes_blend_params · play_fill · play_clip · uiScriptBridge · script smoke 25

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Fill opacity + clipping are recordable and playable.
- Actions paint play dual-writes blend params to PaintWorkspace (flatten fidelity).
- Opacity/fill scrub: pointerup/blur/keyup once (`lastCommitted*`).
