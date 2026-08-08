# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Proxy · actions · Liquify · Blur Gallery)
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
| **P5-08 Proxy View UI** | LIVE: evaluate + badge + full-res action + reduced blit + Memory prefs pressure (`bd3401c`) |
| **P6-02 Actions depth** | resize/comps/profile play on DocTree; layer_comps on Document (`f92281c`) |
| **P6-16 Liquify** | Filter ▸ Liquify… + dab pad + host mesh commit (`61e28a5`) |
| **P6-17 Blur Gallery** | Filter ▸ Blur Gallery… kinds → paint filters |
| **P4-13 MissingFonts** | Dialog LIVE; type commit probes ink |
| **Exit #6 tooling** | `tools/font-tofu-host/report-host.mjs` multi-OS JSON handoff |
| **Exit #1 handoff** | `tools/style-fidelity/HANDOFF.md` operator steps |

## Tests

`packages/ui/test/proxyView.test.ts` (16) · missingFontDetect · typeTool (prior)

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — external #1/#6/#9 |
| **4** | Progress doc marks DONE (synthetic corpus; PS human gate Manual) | Partial vs real PS |
| **5** | Desktop code + Proxy UI DONE; iPad packaging **SCAFFOLD** | Unmeasured B.1 host |
| **6** | Synthetic CLI/actions DONE; CAF OUT; **actions paint no-ops residual** | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — remaining blockers are **external only**:
1. **#1** `PSYCLONE_STYLE_GOLDENS` from Photoshop (never self-bless) — see `tools/style-fidelity/HANDOFF.md`
2. **#6** glyph ink proof on **macOS + Linux** (Windows host presence PASS; `report-host.mjs` per OS)
3. **#9** packaged Electron content-process taskkill — `tools/electron-kill-e2e/PACKAGED.md`

Also: Pattern Stamp / Content-Aware = Phase 6 · FreeType outline = ADR-025

## Next unblocked (ranked)

1. **P5-11** real Windows display ICC bytes + soft-proof UI wire
2. **P5-09** Image ▸ Mode ▸ 16 Bits product path
3. Part B product benches harness (not reference host)
4. Wire core blur_gallery kernels into ApplyPaintFilter (iris/tilt/spin exact)
5. Pixel action play (paintStroke/filter) would need Action↔PaintWorkspace bridge

external **#1/#6/#9** for Phase 3 product-complete; iPad packaging (human/macOS); real PS corpus for Phase 4 gates
