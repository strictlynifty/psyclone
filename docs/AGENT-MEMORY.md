# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (flatten + lock + translateLayer)
**6f51fb4:** 6f51fb4 · branch `main`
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
| 6f51fb4 | **translateLayer** record+play (Move/nudge) |
| `02966dc` | flattenVisible paint dual-write + setLayerLocked |
| `00d07c5` | reorderLayer |

## Tests

play_with_paint_translate · flatten · lock · actionsSession · recordability **39** · smoke **29**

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
- flattenVisible: DocTree + paint flatten_visible_to(dest).
- setLayerLocked: host chrome only (DocTree play Ok).
- translateLayer {layerId, dx, dy}: paint-only; coreTranslateLayer auto-records.
- reorderLayer {layerId, towardTop}; UI up = towardTop true.
