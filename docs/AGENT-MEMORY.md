# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (fill/clipping + menu host record fallbacks)
**872379f:** 872379f · branch `main`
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
| 872379f | **setLayerClipping** record+play |
| `a542591` | **setLayerFillOpacity** record+play (was core-applied, never recorded) |
| Prior | P6-20 chrome i18n batch |

## Tests

history play_clipping · play_fill_opacity · uiScriptBridge **10** · recordability 35 cmds · script smoke 25

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual (P6-01 fill+clip closed) |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once (`lastCommitted*`).
- **Fill opacity** `setLayerFillOpacity` {layerId, fillOpacity 0–255}.
- **Clipping** `setLayerClipping` {layerId, clipping:bool} — record on toggle + core blend path.
- Spanish stubs must not re-declare es keys.
