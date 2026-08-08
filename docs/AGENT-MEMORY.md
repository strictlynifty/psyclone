# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Layer Comps panel · Indexed/Bitmap · Floyd–Steinberg)
**Tip:** *(pin after commit)* · branch `main`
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
| **P6-14 Layer Comps UI** | Comps panel + session; core update/delete |
| **P6-13 Indexed/Bitmap** | Mode commands + FS dither core + bitmap expand |
| **Prior** | `cfc58fa` blend→GPU · File Open HDR · registry |

## Tests

update_and_delete_comp · floyd_steinberg · compsSession · bitmap_expand

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · comps UI · Indexed/Bitmap · HDR; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. PSD 1065+cmls write pairing for comps export (Photoshop round-trip)
2. Palette editor UI for Indexed (residual)
3. B.1 on B.4.6 reference host; EXR (ADR-025)

external **#1/#6/#9**; iPad packaging (human/macOS)
