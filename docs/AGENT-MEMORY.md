# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (OpaqueBag ingest · path 10k · smart mask · corpus 200 · CMM demotion)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs / large phase chunks. Memory + main recover context.

---

## Session rule

Phase-scale chunks (not thin slices). Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Undo / Redo (**critical** — still fixed; do not regress)

| Rule | Detail |
|------|--------|
| What undoes | Paint-host tiles only (`UndoPaint` / `.psy` snapshot stack) |
| **Never** on undo | `openDocument` / `mirrorFromCoreLayers` |
| **Never** on undo | `replace_document_with_layers` in wasm |
| Empty stack | Status only — no structural change |
| Size patch | Only if workspace W/H actually changed |
| Package | Real opacity/blend/visible per layer |
| **Clear stack** | On ResetPaintWorkspace / ImportPsy |
| After undo | Re-apply mirror blend/opacity/vis onto paint host |
| Register | `registerOrReplaceCommand` for edit.undo/redo |

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This batch (2026-08-07)

### OpaqueBag on ingest/write (**P4-01 foundation**)
| Piece | Status |
|-------|--------|
| `ingestPsd` | Light preserve bag from unmodelled tagged keys (no heavy tier3 parse — OOM fix) |
| `preserveCount` / notes | Diagnostics |
| `writeModelledPsd` | `preserve` → `extraTagged` re-emit by layer index |
| Helpers | `applyPreserveToWriteLayers`, `extraTaggedByOwner` |

### Exit criteria movement
| # | Status |
|---|--------|
| 2 Smart 12-stack + shared mask | Unit: 12 filters + singular mask cardinality |
| 7 CMM / lcms2 | **MVP-0 demoted** — matrix Convert + Assign; `cmm_transform_available=false` |
| 8 Path booleans 10k | Rust unit 10_000 pairs all ops |
| 9 Kill recovery | Unit kill-sim (dirty journal + checkpoint psy) |
| 10 Corpus ≥100 | **200 synthetic** (`tools/psd-corpus/count.mjs`) |

### Style structural
| Piece | Status |
|-------|--------|
| `ten_effect_kinds_in_render_order` | All 10 EffectKind unique in render_order |

## Still open (do not claim Phase 3 product-complete)
1. Style ±2/255 40-case measurement  
2. Interactive <100 ms 60-layer bench  
3. Full Electron kill e2e  
4. Photoshop-provenance corpus (synthetic ≠ public PS)  
5. Opaque re-emit fidelity against real PSDs  

## Prior live
Type/shape re-edit · multi-layer Convert · float · filters · export · journal IPC · fonts LFA

## Next
1. Style fidelity harness vs synthetic/PS goldens  
2. `bench/style-stack` + gate  
3. OpaqueBag session store for Save PSD  
4. Phase 4 EngineData / Blend If when ready  

## Verify

```powershell
node tools/psd-corpus/count.mjs
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
