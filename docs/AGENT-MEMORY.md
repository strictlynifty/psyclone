# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (setLayerStyle + channel/patch/light/pattern)
**Tip commit:** `(pending)` · branch `main`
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
| (this) | **setLayerStyle** record/play dual-write |
| 9fe74ba | selectLayerChannel / patchSelection / setGlobalLight / fillPaintPattern |
| 39fabc4 | selectQuick / selectColourRange / workPathBoolean |
| Prior | path/fade/stroke/transform/masks/gradient/selection + toolbar flyouts |

## Tests

recordability **80** · script smoke **70** · play_with_paint setLayerStyle green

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
- Selection suite + masks + gradient + stroke + transform + paths + fade (prior).
- selectQuick / colourRange / workPathBoolean / selectLayerChannel dual-write.
- patchSelection / fadeLastOp best-effort on play when preconditions missing.
- fillPaintPattern optional inline define (`tileWidth`/`tileHeight`/`rgbaB64`) for self-contained Actions.
- setLayerStyle paints style stack on play; optional pattern inline for patternOverlay.
- After corePlayAction: mirror re-read store each step.
