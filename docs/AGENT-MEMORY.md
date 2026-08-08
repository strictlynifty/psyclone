# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Type shell · Character/Paragraph/Paths/SF i18n)
**Tip:** `000a44f` · branch `main`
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
| `635d53d` | Character / Paragraph / Paths / Smart Filters i18n |
| `000a44f` | Type panel shell (mask/warp/bend/hint) i18n |
| Prior | opacity commit-once · Histogram/Patterns/Clone/Shape |

## Tests

paragraphPanel **2** · smartFilters **6** · typeTool **10** · textWarp **20** · i18n **7**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- Live scrub uses `coreSetLayerBlend({ record: false })`.
