# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (ICO read · artboard membership · i18n titles)
**Tip:** (post-commit) · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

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
| **P6-11 ICO read** | Core + host BITMAP decode; File Open; matrix read=yes |
| **P6-11 TGA read** | Core + host; matrix read=yes |
| **P6-15 membership** | layer→artboard map on Move auto-nest; panel counts |
| **P6-15 artb/artd** | Progressive R/W + open seed |
| **P6-20 i18n** | Panel titles via `t()` |

## Tests

ico (core+host) · artboardsSession (8) · tga · i18n

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Formats TGA/ICO R/W · artboards · comps · i18n · HDR; CAF OUT | EXR ADR-025; full artboard reparent residual |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. EXR (ADR-025 escalate) — blocked on dep policy
2. Core layer-arena reparent into artboard groups (true nesting)
3. B.1 on B.4.6 reference host
4. Broader menu-string i18n

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- ICO host path: BITMAP only; PNG-in-ICO needs core wasm (host returns null with status honesty).
- Artboard membership is a **host Map**, not Document tree reparent — export still uses empty group markers + artb/artd.
