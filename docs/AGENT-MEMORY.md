# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (PNG-in-ICO · Select/Layer/Edit menu depth)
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
| **P6-11 PNG-in-ICO** | Host async decode via createImageBitmap; open path uses async |
| **Native Select/Layer/Edit** | Deep menus wired to existing command ids |
| **Script example** | `scripts/examples/visibility-comp.json` |
| Prior | UI script bridge · Image Mode · proof status · recordability · human-required |

## Tests

icoDecode **3** · buildMenu

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- PNG-in-ICO on host uses browser PNG decoder (no ADR-025 png crate on TS path).
- Native menus only wire ids already registered in `registerAll` / select registry.
