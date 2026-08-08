# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (actions new/import/export · rename/resize record)
**Tip:** *(pin after commit)* · branch `main`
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
| **Actions panel** | New / Import JSON / Export JSON / Clear / Delete / current selection |
| **Record hooks** | rename → setLayerName; image size → resizeDocument |
| Prior | command palette · Actions↔script bridge · human-required |

## Tests

actionsSession **3**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Action JSON export uses the same step shape as Run Script for round-trip.
- Recording only while Record is on; play does not re-record.
