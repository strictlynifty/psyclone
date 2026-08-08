# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (host opacity/blend record · Layer Style · panel a11y)
**Tip:** *(after commit)* · branch `main`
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

## This batch

| Piece | Status |
|-------|--------|
| **Host opacity/blend record** | Layers panel records when core is down (not only via coreSetLayerBlend) |
| **Layer Style i18n** | Dialog chrome, Enabled, merge, Global Light, OK/Cancel |
| **FilterParamDialog** | Cancel/OK via `t()` |
| **Touch search** | Menu search placeholder localised |
| **Panel list a11y** | Layers/Channels/Paths/Smart filters/Radial close via catalog |
| Prior | Color Range · History · modals · rename record |

## Tests

i18n **7** · layerStyleDialog **3** · filterParam **1** · layers **3** · smartFilters **6**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/blend recording: core path still records on successful `coreSetLayerBlend`; host-only fallback records when core is unavailable so Record stays useful without wasm.
- Layer Style effect **names** stay English product labels (Drop Shadow, …).
