# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (flattenVisible + setLayerLocked)
**02966dc:** 02966dc · branch `main`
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
| 02966dc | **flattenVisible** paint dual-write + session mirror; **setLayerLocked** record/play |
| `00d07c5` | reorderLayer record/play |

## Tests

play_with_paint_flatten · play_set_layer_locked · actionsSession · uiScriptBridge · recordability **38** · smoke **28**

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
- flattenVisible: DocTree collapse + paint flatten_visible_to(dest).
- setLayerLocked is host-session only (DocTree play accepts Ok); lock is chrome not paint.
- reorderLayer {layerId, towardTop}; UI up = towardTop true.
