# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (selection Actions suite complete for common ops)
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
| (this) | **selectTransparency** + selectModify + selectMagicWand |
| 23990f3 | **selectModify** + **selectMagicWand** |
| b6e581a | selectInverse + options bar i18n tool labels |
| 8bc964c | selectAll / deselect / selectRect |
| Prior | toolbar flyouts/footer/shape/type + fill-flood-crop/flip |

## Tests

actionsSession **15** · recordability **57** · script smoke **47** · play_with_paint select **6**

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
- Selection Actions: selectAll, deselect, selectRect, selectInverse, selectModify, selectMagicWand, selectTransparency.
- coreModifySelection: invert → selectInverse; other ops → selectModify. Marquee/wand mode `new` only auto-record.
- After corePlayAction: mirror re-read store each step.
