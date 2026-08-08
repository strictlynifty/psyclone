# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (colorLabel + setSmartPlacement + mirror fix)
**e0bfa2b:** e0bfa2b · branch `main`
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
| e0bfa2b | **setLayerColorLabel** + **setSmartPlacement** record/play; mirror re-getState per step |
| `6f51fb4` | translateLayer |
| `02966dc` | flattenVisible + setLayerLocked |

## Tests

actionsSession **22** · play_color_label · recordability **41** · smoke **31**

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
- setLayerColorLabel: host chrome 0–7.
- setSmartPlacement: paint SO placement + session smartPlacement; filters reeval on host path.
- translateLayer / reorderLayer / flattenVisible as prior.
