# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (setLayerFillOpacity record/play)
**Tip:** a542591 · branch `main`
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
| `a542591` | **setLayerFillOpacity** record+play (Actions/scripts/core registry); was applied but never recorded |
| `0481a37` | Properties type-meta labels |
| `0aa438b` | Adjust titles + Navigator + es stubs |
| `5bfa6b4` | OptionsBar tool labels |
| `86591c5` | Full toolbar tool.* |

## Tests

history **35** · uiScriptBridge **13** · recordability report 34 cmds · script smoke 24

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual (P6-01 fill opacity closed) |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- **Fill opacity is recordable** as `setLayerFillOpacity` {layerId, fillOpacity 0–255}; play via DocTree + UI bridge dual-write.
- Spanish stubs must not re-declare keys already in the es catalog.
- Toolbar LIVE_TOOLS always resolves labels via i18n keys.
