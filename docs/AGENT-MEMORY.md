# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (session mirror delete/merge/dup + selection prune)
**Tip:** `3f44c14` · branch `main`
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
| `3f44c14` | Prune **selectedLayerIds** on remove/merge |
| `0f3fe49` | Session mirror **deleteLayer / mergeDown / duplicateLayer** (fixed dest) |
| Prior | paint delete/merge dual-write; session mirror blend + present after corePlayAction |

## Tests

sessionStore **22** · actionsSession **6**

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
- `removeLayer(id)` works for non-active layers; prunes multi-select.
- `duplicateLayerStructure(destId)` is idempotent for Action re-play.
