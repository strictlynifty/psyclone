# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (selectEllipse/polygon + layer mask Actions)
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
| (this) | **selectEllipse / selectPolygon** + **add/reveal/hide/apply/delete LayerMask** |
| 0ec8b53 | selectTransparency |
| 23990f3 | selectModify + selectMagicWand |
| Prior | selectAll/deselect/rect/inverse + toolbar flyouts |

## Tests

actionsSession **16** · recordability **64** · script smoke **54** · selection play suite green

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
- Selection Actions suite: all/deselect/rect/ellipse/polygon/inverse/modify/wand/transparency.
- Layer mask Actions: addLayerMask (selection→mask), revealAll/hideAll/apply/delete; session `hasLayerMask` mirror.
- After corePlayAction: mirror re-read store each step.
