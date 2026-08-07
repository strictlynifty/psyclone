# Phase 3 exit criteria — live tracker

Normative criteria: `docs/09-Implementation-Roadmap.md` § Phase 3 Exit criteria.  
This file is an **honest status board** for agents — not a waiver of the Spine.

**Last updated:** 2026-08-07

| # | Criterion (abridged) | Status | Notes |
|---|----------------------|--------|-------|
| 1 | Ten layer styles ±2/255 vs PS (40-case) | **Partial** | Engine + presets LIVE; full 40-case not closed |
| 2 | 12-filter smart stack, one shared mask | **Partial** | Stack + shared mask LIVE; 12-filter assert incomplete |
| 3 | 60-layer / 20-adj interactive <100 ms | **Unverified** | Needs bench harness run |
| 4 | Descriptor harvester 100% corpus keys | **Pass** | `harvest --strict` clean (small corpus) |
| 5 | Type round-trip corpus cat 7 | **Partial** | Authoring + re-edit LIVE; full corpus structural only |
| 6 | Font fallback zero tofu (emoji+CJK) | **Partial** | FallbackChain policy + LFA metrics; tofu not proven on 3 OS |
| 7 | lcms2 wasm + ΔE≤1.0 Convert | **Fail / deferred** | `cmm_transform_available()=false`; matrix host path |
| 8 | Path boolean prop test 10k pairs | **Partial** | Booleans exist; 10k prop not gated in CI |
| 9 | Crash recovery kill mid-stroke | **Partial** | Journal + Electron FS scan/IPC; kill test not automated |
| 10 | Corpus ≥100 green | **Fail** | Far below 100 public files |
| 11 | No bench regression + style-stack | **Unverified** | |

## Phase 4 entry blockers (honest)

1. **lcms2/qcms** — exit #7 open (MVP-0 allows demote Convert).  
2. **Corpus size** — exit #10.  
3. **Style/smart fidelity matrices** — exit #1–2 need measurement.  
4. **OpaqueBlock preservation** — Phase 4 primary; TS `preserve.ts` scaffold ready.

## What is solid enough to keep building on

- Paint host + undo policy (do not reopen).  
- SO / smart filters / type-shape live markers + re-edit.  
- Dock float, channels isolate, export/TIFF, journal host.  
- Descriptor harvest CI gate (for current corpus).

## Agent rule

Do **not** mark Phase 3 complete in README/release notes until #4+#9 are green and #7 is either green or **explicitly** demoted with product sign-off in AGENT-MEMORY.
