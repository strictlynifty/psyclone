# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Radiance HDR decode + multi-mode GPU composite)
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
| **Radiance HDR decode** | RGBE RLE+raw → RGBA8; decode_auto + format matrix |
| **Multi-mode composite** | WebGL2 27-mode blend switch (uniform); precompile set test |
| **Prior** | `8b581f3` HDR Toning · normal composite · B.1 honesty |

## Tests

hdr_decode_raw · decode_auto_hdr · compositePass precompile · matrix_hdr

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 clear/blit/multi-mode composite + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · liquify · HDR toning/decode · F32 A2; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Wire present graph multi-mode from live layer blend modes (still FlattenRgba→blit primary)
2. B.1 product_profiles on B.4.6 reference host (external/hardware)
3. EXR / float HDR I/O (ADR-025)

external **#1/#6/#9**; iPad packaging (human/macOS)
