# Agent memory — durable handoff (read first every session)

****Last updated:** 2026-08-08 (toolbar flyouts + footer + shape/type flyouts)
****Tip commit:** `6014f0e` · branch `main`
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
| (this) | **Toolbar footer** FG/BG · QM · F · column 44/84; **shape flyout** kinds |
| 11887a3 | **Toolbar flyouts** (`02` §5.1) — pen/heal/eraser/… share one slot |
| 2c46955 | **clearLayerRect** record/play |
| Prior | flip/rotate/fill/flood/crop/newGroup/newLayer + Actions residual |

## Tests

toolbarSlots **6** · toolKeyboard **12** · shapeToolIds **2** · recordability **50**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Toolbar: `TOOLBAR_SLOTS` canonical; flyout = long-press 400ms / RMB / drag 4px; Alt-click cycles; Shift+letter cycles.
- Toolbar footer: FG/BG colour (D/X), Quick Mask (Q + menu sync via `psy:quick-mask`), screen mode F (0–2 + fullscreen API).
- Column toggle persists `psy.toolbar.columns` → `--psy-dim-toolbar` 44|84.
- Shape flyout: `shape`/`shapeEllipse`/`shapePolygon`/`shapeLine` → `shapeToolSettings.kind` via `shapeToolIds.ts`.
- After corePlayAction: mirror re-read store each step; fill/flood/crop/flip/clearLayerRect dual-write.
