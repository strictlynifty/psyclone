# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Filter Gallery + Missing Fonts i18n)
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
| **Filter Gallery / Missing Fonts i18n** | Dialog chrome via `t()` |
| Prior (`9d14da2`) | batch `{action}` fix · play action on batch · Automate/recovery/palette i18n |

## Tests

filterGallery **2** · missingFontDetect **3** · i18n **7**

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
