# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (HDR Toning + GPU normal composite + B.1 honesty)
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
| **HDR Toning** | Image ▸ Adjustments paint filter (reinhard/exposure/highlight) |
| **GPU normal composite** | WebGL2 compositePass + present clear/blit/composite IR |
| **B.1 honesty** | report-phase5 marks hard budgets GAP; product_profiles informational |
| **Prior** | `bea9e1a` WebGPU sample-blit · A2 linear · 32-bit preview |

## Tests

hdr_toning_reinhard · linear_multiply · presentBitDepth · gpu backend

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 clear/blit/normal-composite + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · liquify · HDR Toning · F32 A2; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full 27-mode GPU composite encode (WGSL permutations into present graph)
2. B.1 product_profiles on B.4.6 reference host (external/hardware)
3. HDR Radiance full decode beyond sniff (P6-11)

external **#1/#6/#9**; iPad packaging (human/macOS)
