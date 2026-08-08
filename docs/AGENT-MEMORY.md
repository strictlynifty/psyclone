# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (colorLabel + smartPlacement + newLayer)
**fb13871:** fb13871 · branch `main`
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
| fb13871 | **newLayer** record/play (fixed layerId) |
| `e0bfa2b` | setLayerColorLabel + setSmartPlacement; mirror re-getState per step |
| Prior | translate, flatten, lock, reorder |

## Tests

actionsSession **23** · recordability **42** · smoke **32**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- After corePlayAction: applyActionStepsToSessionMirror + present (**re-read store each step**).
- newLayer {layerId, name, previewColor?} — fixed id for re-play + paint ensure.
- setLayerColorLabel 0–7 host chrome; setSmartPlacement paint SO + session.
