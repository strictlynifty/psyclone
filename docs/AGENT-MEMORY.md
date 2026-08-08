# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (reorderLayer record/play)
**00d07c5:** 00d07c5 · branch `main`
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
| 00d07c5 | **reorderLayer** record+play (DocTree frac swap + paint + session mirror) |
| `3f44c14` / `0f3fe49` | session mirror delete/merge/dup + selection prune |

## Tests

ops reorder_swaps · play_reorder · play_with_paint_reorder · sessionStore **23** · uiScriptBridge · recordability **37** · smoke **27**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- After corePlayAction: applyActionStepsToSessionMirror + present.
- `reorderLayer` {layerId, towardTop} — UI "up"/forward = towardTop true.
- DocTree reorder swaps sibling fracs (INV-39); paint uses order.swap.
