# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (opacity commit-once · hist/clone/shape i18n)
**Tip:** `4d672b8` · branch `main`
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
| `abe04ad` | Opacity/fill commit-once (pointerup/blur/keyup + lastCommitted dedupe); menu opacity host record; Histogram/Patterns/Clone i18n |
| `4d672b8` | Shape properties panel chrome i18n |
| Prior | scrub record:false · script fallbacks · Info |

## Tests

layers · histogramBins · cloneSource · patternStore · shapeReedit · i18n

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions steps commit on pointerup **or** blur/keyboard, but **once per value** (`lastCommittedOpacity` / `lastCommittedFill`).
- Live scrub still uses `coreSetLayerBlend({ record: false })`.
