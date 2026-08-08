# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (path convert + fade + work path set + prior)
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
| (this) | **selectionToWorkPath / workPathToSelection / setWorkPath* / fadeLastOp** |
| 62cc658 | strokeSelection + transformLayer |
| 2978ba5 | applyGradient |
| be79e71 | ellipse/polygon + layer masks |
| Prior | selection suite + toolbar flyouts |

## Tests

recordability **72** · script smoke **62** · path/fade play green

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
- Selection + mask + gradient + stroke + transform Actions (prior).
- Path: selectionToWorkPath, workPathToSelection, setWorkPathRect, setWorkPathPolyline.
- fadeLastOp: best-effort on play (no fade base → skip, do not abort Action).
- After corePlayAction: mirror re-read store each step.
