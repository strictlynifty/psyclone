# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (layer ops record + play no re-record)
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
| **Play no re-record** | `playNamedAction` suspends `recording` for host+core play paths |
| **Layer ops record** | duplicate / delete / mergeDown / flattenVisible menu hooks |
| Prior | comps/artboard/export record · Actions JSON · command palette |

## Tests

actionsSession **4** (incl. play-while-recording)

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs · residual polish OK |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Action JSON export uses the same step shape as Run Script for round-trip.
- Recording only while Record is on; play does not re-record (recording off during play).
- Panel Apply Comp records **before** async core dual-write so a failed flatten still leaves a step.
- Export WebP/GIF/BMP/TGA/ICO/HDR remain UI-only (not on P6-01 script seed) — only png/jpeg/tiff map to recordable ids.
