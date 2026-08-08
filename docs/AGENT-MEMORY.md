# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Actions play gaps + mask params)
**debcf04:** debcf04 · branch `main`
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
| debcf04 | **setLayerMaskParams** record+play; scrub commit once |
| `1196649` | Play artboards/membership/exportJpeg|Tiff/duplicate; paint **visibility** dual-write |
| `e141dc3` | paint dual-write opacity/fill/blend/clip on play |
| `872379f` / `21d2349` / `a542591` | fill opacity + clipping record/play |

## Tests

play_* **11** · uiScriptBridge **11** · recordability **36** · script smoke **26**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Fill/clipping/mask params are recordable; scrub commits once via lastCommitted*.
- play_action_with_paint dual-writes blend **and visibility** and mask params to paint.
- exportJpeg/exportTiff/newArtboard/membership/duplicate no longer abort play.
- Artboard play accepts host {artboardId,width,height} and registry {id,bounds} shapes.
