# Phase 1 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md`. Task IDs: `09` §4.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
DONE through: P1-01…P1-28 (except deeper PSD Tier2/fidelity), GPU stack, compositor graph,
  history, apply, selection, viewport/tools skeleton, PSD Tier1.
NEXT: P1-29 PSD Tier 2, P1-30 preflight, P1-31 codecs, P1-33 fidelity harness,
  deepen P1-22 Offscreen worker path, P1-34 recover golden, P1-35 benches.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust
```

## 2. Status

| ID | Status |
|---|---|
| P1-01…08,14 | DONE |
| P1-09…13,19,20 | DONE (GPU + shaders + IR helpers) |
| P1-15…18,21 | DONE (graph/clip/alpha/dirty/history) |
| P1-22 | DONE skeleton — PresentPipeline + ViewportHost |
| P1-23 | DONE — view model TS + Rust |
| P1-24/25 | DONE skeleton — InputRouter + move/hand/zoom/rotate tools |
| P1-26 | DONE skeleton — OverlayRenderer imperative 2D |
| P1-27 | DONE |
| P1-28 | DONE — PSD Tier 1 header + raw RGB composite |
| P1-32 | DONE partial — new_document + DPI |
| P1-34 | DONE skeleton — installRecovery backoff |
| P1-36…39 | DONE |
| P1-30 preflight | DONE |
| P1-31 PNG codec + hub | DONE (JPEG sniff; zune-jpeg not in workspace) |
| P1-29,33,35 | pending |

## 3. Escalations

None.