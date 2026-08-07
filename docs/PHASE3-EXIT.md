# Phase 3 exit criteria — live tracker

Normative criteria: `docs/09-Implementation-Roadmap.md` § Phase 3 Exit criteria.  
This file is an **honest status board** for agents — not a waiver of the Spine.

**Last updated:** 2026-08-07 (lfx2 shallow · Electron kill e2e FS · mask dens/feath UI)

| # | Criterion (abridged) | Status | Notes |
|---|----------------------|--------|-------|
| 1 | Ten layer styles ±2/255 vs PS (40-case) | **Partial→stronger** | 40-case determinism; **lfx2 shallow map** (incl. ebbl/pattern) → ImportLayerStyle + raw re-emit; **P3-08 bevel Smooth** + pattern overlay presets; **`PSYCLONE_STYLE_GOLDENS`**; ±2/255 open |
| 2 | 12-filter smart stack, one shared mask | **Partial→stronger** | 12-stack reopen + shared mask cardinality |
| 3 | 60-layer / 20-adj interactive <100 ms | **Partial→stronger** | ROI + empty skip + multi-scenario cost model + measured doc-cache ROI p50; **product wasm wall-clock not measured** |
| 4 | Descriptor harvester 100% corpus keys | **Pass** | `harvest --strict` clean |
| 5 | Type round-trip corpus cat 7 | **Partial→stronger** | Authoring + re-edit + **`typeCorpusCat7` 8 structural kinds** (INV-30); EngineData composites still open |
| 6 | Font fallback zero tofu (emoji+CJK) | **Partial→stronger** | Policy + **`FallbackMetrics`** unit tests (emoji+CJK under default ranges); **3-OS real faces not proven** |
| 7 | lcms2 wasm + ΔE≤1.0 Convert | **Demoted (MVP-0)** | Matrix Convert; Assign Profile ships |
| 8 | Path boolean prop test 10k pairs | **Pass (unit)** | 10_000 pairs × 4 ops |
| 9 | Crash recovery kill mid-stroke | **Partial→stronger** | Kill-sim + auto-checkpoint + **Electron FS recovery e2e** (`recoveryKillE2e`); packaged process-kill still open |
| 10 | Corpus ≥100 green | **Pass (synthetic)** | 200 files |
| 11 | No bench regression + style-stack | **Partial→stronger** | bench exists + **`baselines/style_stack.json` scaffold** (null until ref machine records) |

**Export fidelity (supporting P2-32/P4-01, not a numbered exit row):** multi-layer PSD Export/Save writes **real per-layer paint pixels** via `Query::LayerRgba`, **lsct groups**, **user masks (channel −2)** + density/feather + preserve re-emit (incl. **raw lfx2**). Channel planes use **PackBits RLE** when smaller. Mask UX dens/feath sliders + paint-on-mask. Styles: **`psyS` + shallow lfx2 import**. Multi-layer fidelity harness in `psd-ts/test/fidelityHarness.test.ts`. PS open-without-repair not yet proven in CI.

## Phase 4 entry blockers (honest)

1. **Style ±2/255 matrix** (exit #1 measurement).  
2. **Interactive perf** (exit #3).  
3. **Kill e2e recovery** (exit #9).  
4. **OpaqueBlock end-to-end** — multi-layer re-emit LIVE; full ordinal/key fidelity vs PS still TBD.  
5. **lcms2** demoted per MVP-0 — Convert uses host matrix; Assign Profile ships.

## MVP-0 demotion sign-off (exit #7)

**2026-08-07 agent + standing operator order:** Convert to Profile ships as **matrix approximation** / tag-only multi-layer when needed. `cmm_transform_available() = false`. Full ΔE gate moves to Phase 4 colour work or a future ADR-025 `qcms` admission. **Assign Profile remains.**

## Agent rule

Do **not** claim Phase 3 *product complete* until #1 measurement and #3/#9 e2e are addressed or explicitly waived. Synthetic corpus #10 is **not** a substitute for Photoshop-provenance public corpus growth.
