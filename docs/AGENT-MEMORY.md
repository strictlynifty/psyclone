# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (menu artboard dual-write + Variables i18n)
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
| **Menu artboard dual-write** | Layer ▸ New Artboard / Preset → `coreArtboardOp` |
| **Variables i18n** | Value column + remove-binding aria localised |
| Prior (`60ab2a2`) | galleryFilter record · membership on nest · Actions i18n · script artboard dual-write |

## Tests

i18n **7** · variables **3**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Filter Gallery records as **`galleryFilter`**; other filter menus as **`applyFilter`**.
- Auto-nest membership is recorded only when the board assignment **changes** (not every move).
- `playNamedAction` still suspends recording for the play duration.
