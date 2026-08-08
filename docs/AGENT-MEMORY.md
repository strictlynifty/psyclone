# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (batch {action} fix + Automate/recovery i18n)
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
| **destPath `{action}`** | Uses real actionName; sanitizes path-hostile chars |
| **Batch play** | After plan, plays matching named action once on active doc (web honesty) |
| **Batch UX** | Action datalist + prefills current Actions selection |
| **i18n** | Batch, Image Processor, Recovery buttons, Command palette chrome |
| Prior | galleryFilter/membership record · artboard dual-write · Actions i18n |

## Tests

batchRunner **3** · i18n **7** · recoveryOffer **3** · commandPalette **2** · actionsSession **4**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Web Batch is **plan + optional single play** on the active document; multi-file FS write stays CLI/Electron.
- `{action}` in file naming is never a hard-coded `"action"` literal.
