# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (WebGPU sample-blit + A2 linear flatten + 32-bit preview)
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
| **WebGPU sample-blit** | rgba8 → A6 float RT via WGSL (both GPU backends clear+blit) |
| **A2 linear flatten** | F32 paint host multiplies in linear light |
| **32-bit preview** | View menu exposure ±1 / reset on present |
| **Prior** | `f34b1ba` / `22e74ad` F32 host · WebGL2 blit |

## Tests

linear_multiply_darker_than_gamma · f32Preview · sampleBlit · prior

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 clear+blit both backends + U16/F32 paint | B.1 hard **GAP** |
| **6** | Actions · liquify · F32 linear flatten · 32-bit preview; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full blend-mode composite shader encode into A6 RT (27-mode GPU path)
2. B.1 product_profiles hard budget measurements
3. HDR Toning adjustment residual (P6-10 remainder)

external **#1/#6/#9**; iPad packaging (human/macOS)
