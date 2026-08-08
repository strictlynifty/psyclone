# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (native Automate/Export menu · a11y residual)
**Tip:** *(pin after commit)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  
**Human blockers:** [`docs/human-required.md`](human-required.md) — goldens, 3-OS glyphs, packaged kill, B.1 laptop, ADR-025, PS open, iPad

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
| **Electron menu** | File ▸ Export matrix + Automate (batch/IP/variables) |
| **P6-22 a11y** | OptionsBar residual + touch menu + dock resize labels |
| **Batch web** | Multi-file picker + runBatch plan path |
| Prior | human-required.md · registry · comps · Variables · CLI 500 · SVG |

## Tests

buildMenu **3** · i18n · registry · batchRunner

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — see human-required A–C |
| **5** | A6 IR + U16/F32 · touch scaffold | B.1 **GAP** · iPad human |
| **6** | Formats · SVG · artboards · Automate menu · CLI 500; CAF OUT | EXR/AVIF/APNG ADR-025 |

## Exit honesty (Phase 3 product-complete)

**NO** — docs/human-required.md A (goldens) · B (3-OS glyphs) · C (packaged kill)

## Blocked (human / policy)

See **`docs/human-required.md`** in full. Agent continues unblocked residual only.

## Decisions

- Automate Batch/Image Processor stay enabled without an open document.
- Export submenu ids must stay in MENU_DOC_COMMANDS for applyMenuState.
- human-required.md is the durable human gate list after context compresses.
