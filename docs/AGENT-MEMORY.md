# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (lfx2 + copy/paste/clear style · mask dens/feath UI · Electron kill e2e · interactive matrix)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs / large phase chunks.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This session shipped

### Exit #1 / P3-28 lfx2 shallow
| Piece | Status |
|-------|--------|
| `packages/psd-ts/src/read/lfx2Style.ts` | DrSh/IrSh/OrGl/IrGl/SoFi/FrFX/ChFX → LayerStyle JSON |
| Prefer `psyS`; fallback lfx2 on ingest | LIVE |
| Raw lfx2/lmfx/lfxs/lrFX in PreserveBag | re-emit on write (SHALLOW_REEMIT_TAGGED_KEYS) |
| ±2/255 vs PS | still open (needs PSYCLONE_STYLE_GOLDENS) |

### Exit #9 Electron kill e2e
| Piece | Status |
|-------|--------|
| `apps/desktop/test/recoveryKillE2e.test.ts` | FS store kill mid-stroke + checkpoint + delete |
| Process GUI kill | still open (no Electron GUI e2e runner here) |

### Exit #3 interactive matrix
| Piece | Status |
|-------|--------|
| Multi-scenario cost model + measured doc-cache ROI p50 | scaffold stronger |
| Product wasm wall-clock | not measured |

### Mask dens/feath UX + ingest
| Piece | Status |
|-------|--------|
| Layers panel density/feather sliders (active+mask) | LIVE |
| PSD mask density/feather → coreSetLayerMaskParams on open | LIVE |

### Fixture OOM guard
| Piece | Status |
|-------|--------|
| userFixtures / userFixturesOpen | sniff head-only; full decode ≤8 MiB |

### P3-07 copy/paste/clear style
| Piece | Status |
|-------|--------|
| `styleClipboard` + Layer ▸ Layer Style menu | Copy / Paste / Clear via ImportLayerStyle |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 external PS goldens ±2/255
- #3 measured product wall-clock (wasm flatten)
- #6 3-OS tofu proof
- #9 full content-process kill e2e (Electron packaged)
- #11 ref-machine style_stack numbers

## Next
1. External PS style goldens (PSYCLONE_STYLE_GOLDENS)
2. Ref-machine interactive + style_stack baselines
3. Packaged Electron force-kill e2e
4. Phase 4 after exit honesty (EngineData write is P4)

## Verify

```powershell
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
