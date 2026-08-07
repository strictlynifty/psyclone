# Phase 3 exit criteria — live tracker

Normative criteria: `docs/09-Implementation-Roadmap.md` § Phase 3 Exit criteria.  
This file is an **honest status board** for agents — not a waiver of the Spine.

**Last updated:** 2026-08-07 (OpaqueBag ingest · path 10k · smart 12-mask · corpus 200)

| # | Criterion (abridged) | Status | Notes |
|---|----------------------|--------|-------|
| 1 | Ten layer styles ±2/255 vs PS (40-case) | **Partial** | Ten kinds + render_order unit tests; **±2/255 40-case not closed** |
| 2 | 12-filter smart stack, one shared mask | **Partial→stronger** | 12-stack reopen + **shared mask cardinality** unit tests |
| 3 | 60-layer / 20-adj interactive <100 ms | **Unverified** | Needs live perf harness |
| 4 | Descriptor harvester 100% corpus keys | **Pass** | `harvest --strict` clean |
| 5 | Type round-trip corpus cat 7 | **Partial** | Authoring + re-edit; structural corpus only |
| 6 | Font fallback zero tofu (emoji+CJK) | **Partial** | Policy + LFA metrics; 3-OS tofu not proven |
| 7 | lcms2 wasm + ΔE≤1.0 Convert | **Demoted (MVP-0)** | See AGENT-MEMORY sign-off; matrix Convert ships |
| 8 | Path boolean prop test 10k pairs | **Pass (unit)** | `path::random_boolean_property` = 10_000 pairs × 4 ops, finite |
| 9 | Crash recovery kill mid-stroke | **Partial** | Journal kill sim unit + Electron IPC; full e2e kill TBD |
| 10 | Corpus ≥100 green | **Pass (synthetic)** | `corpus/` **200** files; `tools/psd-corpus/count.mjs` |
| 11 | No bench regression + style-stack | **Unverified** | `pnpm bench` / style-stack case not gated |

## Phase 4 entry blockers (honest)

1. **Style ±2/255 matrix** (exit #1 measurement).  
2. **Interactive perf** (exit #3).  
3. **Kill e2e recovery** (exit #9).  
4. **OpaqueBlock end-to-end** — ingest bag LIVE; full re-emit fidelity TBD.  
5. **lcms2** demoted per MVP-0 — Convert uses host matrix; Assign Profile ships.

## MVP-0 demotion sign-off (exit #7)

**2026-08-07 agent + standing operator order:** Convert to Profile ships as **matrix approximation** / tag-only multi-layer when needed. `cmm_transform_available() = false`. Full ΔE gate moves to Phase 4 colour work or a future ADR-025 `qcms` admission. **Assign Profile remains.**

## Agent rule

Do **not** claim Phase 3 *product complete* until #1 measurement and #3/#9 e2e are addressed or explicitly waived. Synthetic corpus #10 is **not** a substitute for Photoshop-provenance public corpus growth.
