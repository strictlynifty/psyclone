# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Action play session mirror + paint delete/merge)
**1d3f154:** 1d3f154 · branch `main`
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
| 1d3f154 | paint dual-write **deleteLayer/mergeDown** on Action play |
| `5a6363a` / `5f3429d` | **session mirror + present** after corePlayAction; ensureArtboard; skip double newLayerComp |
| `debcf04` | setLayerMaskParams record+play |
| `1196649` | artboard/export/duplicate play; paint vis dual-write |

## Tests

actionsSession · artboards ensure · play_with_paint_delete · play_* 

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- After `corePlayAction`: always `applyActionStepsToSessionMirror` + present.
- Host residual after core: applyLayerComp + artboard ensure/membership only.
- paint play dual-writes blend/vis/mask **and** delete/merge.
