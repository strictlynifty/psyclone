# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (blend→GPU IR · File Open HDR · P6-09 registry)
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
| **Live blend → GPU IR** | Layers panel / cycle command → `setPresentCompositeBlendMode` |
| **File Open HDR** | sniff + host RGBE decode + load tiles |
| **P6-09 registry** | Rust+TS builtins (hdr/bmp/hdrToning); external closed |
| **Prior** | `987d23f` core HDR decode · multi-mode compositePass |

## Tests

blendModeIndex · hdrDecode · openFormat · registry · builtins_include_hdr

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR blend mode from live layer + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · HDR open/toning · registry seams; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Per-layer GPU composite stack (still FlattenRgba primary for document canvas)
2. B.1 product_profiles on B.4.6 reference host (external/hardware)
3. EXR / float HDR I/O (ADR-025)

external **#1/#6/#9**; iPad packaging (human/macOS)
