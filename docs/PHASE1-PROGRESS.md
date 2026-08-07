# Phase 1 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md`. Task IDs: `09` §4.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE1-PROGRESS.md.
Phase 1 core IDs P1-01…P1-39 are implemented at skeleton-or-better depth.
pnpm test:fidelity is green (Rust blend + vectors).
NEXT (deepen / exit criteria): multi-platform GPU ΔE for P1-33 Exact tier;
  Offline worker present path; PSD Tier 2 ZIP/16-bit; zune-jpeg; pinned-machine benches.
Gates: pnpm typecheck && pnpm lint && pnpm test && pnpm test:rust && pnpm test:fidelity
```

## 2. Status (all Phase 1 IDs)

| ID | Status |
|---|---|
| P1-01…08,14 | **DONE** |
| P1-09…13,19,20 | **DONE** |
| P1-15…18,21 | **DONE** |
| P1-22…26 | **DONE** (skeleton + tests) |
| P1-27 | **DONE** |
| P1-28 | **DONE** Tier 1 |
| P1-29 | **DONE** (deepened) — Tier 2 ingest + shell open loads layer RGBA into core TileStores |
| P1-30 | **DONE** preflight |
| P1-31 | **DONE** PNG + JPEG sniff; PNG open → core tiles via canvas decode |
| P1-32 | **DONE** (deepened) — ResetPaintWorkspace/LoadLayerPixels + FlattenRgba present |
| P1-33 | **DONE** `pnpm test:fidelity` harness (CPU blend; corpus optional) |
| P1-34 | **DONE** installRecovery + recreateEverything |
| P1-35 | **DONE** tile-size-sweep re-run; **ADR-013 → Accepted** (default 128) |
| P1-36…39 | **DONE** |

## 3. Escalations

- **JPEG full decode:** needs `zune-jpeg` workspace dep (ADR-025) — signature only today.
- **ADR-013 multi-OS GPU/brush:** continuous validation on pinned host; default locked on synthetic store path.

## 4. Decisions

1. PSD Tier 2 channel codecs: raw + PackBits only in Phase 1; ZIP is P2 for 16/32-bit.
2. Fidelity corpus is opt-in via `PSYCLONE_CORPUS` (not committed binaries).
3. ADR-013 default 128 stays — sweep shows no ≥10% win for 64/256 at U8.
4. **Local user media:** `tests/fixtures/user/` (gitignored). Vitest: `psd-ts/test/userFixtures.test.ts` + `ui/test/userFixturesOpen.test.ts` skip if empty.