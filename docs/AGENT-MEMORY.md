# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P6-15 artboards host + core)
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
| **P6-15 Artboards** | Core model + auto-nest rules; host panel/overlay/presets; Layer ▸ New Artboard |
| **P6-14 Layer Comps R/W** | 1065+cmls write/decode; open seeds visibility maps |
| **P6-13 palette + halftone** | Indexed dialog; Bitmap threshold/Bayer/halftone |

## Tests

artboard core (8) · artboardsSession (6) · cargo test core 564 · dockWorkspaces

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · comps · Indexed · **artboards host** · HDR; CAF OUT | PSD artb/artd still opaque preserve |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Artboard ↔ PSD `artb`/`artd` progressive parse/write (still Tier B preserve)
2. Move tool auto-nest reparent into artboard group (host layer tree)
3. B.1 on B.4.6 reference host; EXR (ADR-025)
4. Adobe 1065 field-for-field smoke when PS available

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Artboards live as a **parallel list** on `Document` (not forcing every doc through group reparent) so web/host paint can adopt without rewriting layer arena.
- Auto-nest picks **smallest area** board containing the point; `prevent_auto_nest` skips.
- Artboards never nest (`can_nest_inside_artboard == false`).
- PSD `artb`/`artd` remain R2 Tier B opaque preserve until a progressive encoder lands.
