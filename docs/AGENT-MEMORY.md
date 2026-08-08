# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (session mirror after core Action play)
**5a6363a:** 5a6363a · branch `main`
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
| 5a6363a | **After corePlayAction**: session mirror + present + host artboard/comps residual |
| `debcf04` | setLayerMaskParams record+play |
| `1196649` | artboard/export/duplicate play; paint visibility dual-write |
| Prior | fill/clip/blend paint dual-write |

## Tests

actionsSession **5** · artboards ensure · uiScriptBridge · play_* 

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Core Action play must call `applyActionStepsToSessionMirror` + present (Zustand never auto-syncs).
- `ensureArtboard({id})` keeps host artboards idempotent with core play.
- Host residual after core: newArtboard/membership/comps only (not blend/vis re-core).
