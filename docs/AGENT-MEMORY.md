# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (blur kernels + product benches)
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
| **P6-17 exact kernels** | field/iris/tilt/spin/path → `ApplyPaintFilter` + Blur Gallery UI |
| **P5-01 product benches** | `cargo test -p psyclone-bench --bench product_profiles -- --test` |
| **P5-11 Windows ICC** | `5afb855` |
| **P6-19 Soft proof** | View menu + present post-process |
| **P5-09 Mode bits** | Image Mode 8/16/32 tags |
| **P5-08 Proxy View** | badge + reduced blit |
| **P6-16 Liquify** | Filter menu + host mesh |

## Tests

iris_blur_gallery · blur_gallery · product_profiles --test · blurGallery UI

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — external #1/#6/#9 |
| **4** | Synthetic corpus DONE; PS human gate Manual | Partial vs real PS |
| **5** | Desktop + Proxy + ICC + product harnesses; iPad **SCAFFOLD** | B.1 hard budgets **GAP** (not ref host) |
| **6** | Actions + Liquify/Blur exact/soft-proof; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — external only: #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked (ranked)

1. Paint-host U16 TileStore conversion (complete P5-09 storage)
2. macOS ColorSync / Linux colord ICC bytes
3. Record product_profiles baselines on this host into bench/baseline.json (honest non-ref)
4. Pixel action play (paintStroke/filter) Action↔PaintWorkspace bridge
5. Wire GPU present to respect document bitDepth A6 formats end-to-end

external **#1/#6/#9**; iPad packaging (human/macOS)
