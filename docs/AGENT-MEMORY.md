# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (ICC · soft proof · 16-bit mode)
**Tip:** `5afb855`+ · branch `main`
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
| **P5-11 Windows ICC** | `GetICMProfileW` + real file bytes + napi fill-buffer (`5afb855`) |
| **P6-19 Soft proof UI** | View menu + proofSession + present paper/gamut post-process |
| **P5-09 Mode bits** | Image ▸ Mode 8/16/32 Bits/Channel tags + A6 RT honesty |
| **P5-08 Proxy View UI** | LIVE (`bd3401c`) |
| **P6-02 Actions depth** | resize/comps/profile (`f92281c`) |
| **P6-16 Liquify** | Filter menu + host mesh (`61e28a5`) |
| **P6-17 Blur Gallery** | kinds → paint filters (`9487ad4`) |

## Tests

napi display_profile (3) · proofSession (3) · proxyView (16) · liquify · blurGallery

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — external #1/#6/#9 |
| **4** | Progress doc marks DONE (synthetic corpus; PS human gate Manual) | Partial vs real PS |
| **5** | Desktop + Proxy + Windows ICC; iPad packaging **SCAFFOLD** | Unmeasured B.1 host |
| **6** | Actions structural + Liquify/Blur/soft-proof UI; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — remaining blockers are **external only**:
1. **#1** `PSYCLONE_STYLE_GOLDENS` from Photoshop (never self-bless)
2. **#6** glyph ink proof on **macOS + Linux**
3. **#9** packaged Electron content-process taskkill

## Next unblocked (ranked)

1. Part B product benches harness (not reference host)
2. Wire core blur_gallery kernels into ApplyPaintFilter (iris/tilt/spin exact)
3. Paint-host U16 TileStore conversion (complete P5-09 storage)
4. macOS ColorSync / Linux colord ICC bytes
5. Pixel action play (paintStroke/filter) Action↔PaintWorkspace bridge

external **#1/#6/#9** for Phase 3 product-complete; iPad packaging (human/macOS)
