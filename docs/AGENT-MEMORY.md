# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (host opacity/blend · Layer Style · Navigator/prefs)
**Tip:** `ef513c3` · branch `main`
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
| `9119f2d` | Host-only opacity/blend record; Layer Style/FilterParam/touch/list a11y i18n |
| `ef513c3` | Navigator, ColorPicker, Memory/Scratch prefs i18n |
| Prior | Color Range · History · modals · rename record |

## Tests

i18n **7** · layerStyle **3** · filterParam **1** · layers **3** · smartFilters **6** · navigatorMath **3**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/blend: core path records on successful `coreSetLayerBlend`; host-only fallback records when core is unavailable.
- Layer Style effect **names** stay English product labels (Drop Shadow, …).
