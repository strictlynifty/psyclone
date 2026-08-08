# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (fill layers · selection save/load · help human-required)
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
| **Layer fills menu** | Solid / Gradient / Pattern fill layers on native menu |
| **Select save/load** | Save/Load Selection + All/Deselect Layers |
| **Export PSD** | File ▸ Export ▸ Export as PSD |
| **Help human-required** | Status + open GitHub docs/human-required.md |
| **Window Preferences** | Native Window ▸ Preferences |
| Prior | PNG-in-ICO · Select modify · script bridge · proof |

## Tests

buildMenu · i18n

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**. Unblocked residual is largely menu/surface polish; product-complete remains human-gated.

## Decisions

- Help ▸ Human-required opens the GitHub blob URL (no local file protocol in web).
- Menu only wires existing `registerAll` / select command ids.
