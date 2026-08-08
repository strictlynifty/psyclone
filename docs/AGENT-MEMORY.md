# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (galleryFilter + membership record + Actions i18n)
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
| **galleryFilter record** | Filter Gallery + script `galleryFilter` seed id (not always applyFilter) |
| **setArtboardMembership** | Move auto-nest records only on change; script dual-writes core |
| **script newArtboard** | Dual-write core DocTree via `coreArtboardOp` |
| **Actions i18n (P6-20)** | Panel chrome via `t()`; es/fr/de/ja stubs for action keys |
| Prior | open/close/layer ops/comps/export record · play suspends record |

## Tests

i18n **7** · actionsSession **4** · uiScriptBridge **7** · artboardsSession **9**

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
