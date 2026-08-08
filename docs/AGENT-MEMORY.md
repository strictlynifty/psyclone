# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (GPU clear/blit IR + F32 paint host)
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
| **GPU clear/blit IR** | WebGL2/WebGPU real clear; WebGL2 sample-blit rgba8→A6 float RT |
| **F32 paint host** | convert/stamp/load + Image Mode 32 + wasm bits=32 |
| **Prior** | `c333eb6` paintStroke auto-record · Actions · wasm play |

## Tests

convert_working_depth (incl F32) · paint_workspace_preserves_u16 · presentBitDepth · gpu backend

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 RT clear/blit + U16/F32 paint + multi-OS ICC | B.1 hard **GAP** |
| **6** | Actions UI+wasm · filter/stroke/liquify · F32 host; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full blend-mode composite shader encode into A6 RT (WebGPU sample path)
2. B.1 product_profiles hard budget measurements
3. F32 linear blend fidelity vectors on paint flatten (A2 honesty)

external **#1/#6/#9**; iPad packaging (human/macOS)
