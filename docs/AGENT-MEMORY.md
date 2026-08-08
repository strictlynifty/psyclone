# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P6-15 artb/artd R/W · i18n)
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
| **P6-15 artb/artd** | Progressive encode/decode; export group markers; open seeds panel |
| **P6-15 Artboards host** | Panel/overlay/presets/Move nest status |
| **P6-20 i18n** | Catalogs + language switcher; Artboards/Comps `t()` |
| **P6-14 Layer Comps** | 1065+cmls R/W + open seed |

## Tests

artboards PSD (5) · artboardsSession (7) · i18n (6) · artboard core (8)

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · comps · Indexed · artboards R/W progressive · i18n · HDR; CAF OUT | Adobe artb field-for-field progressive |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Expand i18n `t()` across menus/panels (coverage residual)
2. Artboard group reparent of paint layers (auto-nest membership, not just markers)
3. B.1 on B.4.6 reference host; EXR (ADR-025)
4. Adobe artb/artd + 1065 open smoke when PS available

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Artboards still a **parallel host list**; PSD export emits **empty top-level group markers** with `artb`/`artd` so structure round-trips without forcing layer-arena reparent.
- Decode prefers document **`artd`**, falls back to per-layer **`artb`**.
- Original Adobe artb/artd also remain in preserve bag when unmodelled (opaque re-emit path).
