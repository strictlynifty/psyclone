# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (strokeSelection + transformLayer + prior Actions)
**Tip commit:** (pin after push) · branch `main`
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
| (this) | **strokeSelection** + **transformLayer** record/play |
| 2978ba5 | applyGradient |
| be79e71 | selectEllipse/polygon + layer mask CRUD |
| Prior | selection suite + toolbar flyouts |

## Tests

recordability **67** · script smoke **57** · stroke/transform play green

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Toolbar: `TOOLBAR_SLOTS` flyouts; footer FG/BG/QM/F; shape/type flyouts.
- Selection + mask + gradient Actions suites (see prior tips).
- strokeSelection: hollow AABB stroke regenerated on play (no pixel payload).
- transformLayer: Free Transform commit dual-writes paint affine.
- After corePlayAction: mirror re-read store each step.
