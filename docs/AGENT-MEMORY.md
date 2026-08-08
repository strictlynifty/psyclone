# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (selection Actions: all/deselect/rect/inverse)
**Tip commit:** `b6e581a` · branch `main`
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
| b6e581a | **selectInverse** + options bar i18n tool labels |
| 8bc964c | **selectAll / deselect / selectRect** record/play |
| 6014f0e | Type flyout H/V + type-mask |
| 61917fd | Toolbar footer + shape flyout |
| 11887a3 | Toolbar flyouts (pen/heal/eraser…) |
| Prior | clearLayerRect / fill-flood-crop / flip-rotate + Actions residual |

## Tests

actionsSession **14** · recordability **54** · script smoke **44** · play_with_paint select **3**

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
- selectAll / deselect / selectRect / selectInverse: paint dual-write; session mirror AABB is best-effort for soft invert; marquee → selectRect; Select All records `selectAll`.
- After corePlayAction: mirror re-read store each step.
