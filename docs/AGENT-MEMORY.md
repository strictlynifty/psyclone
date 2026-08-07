# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (bevel P3-08 + pattern overlay + lfx2 map · prior: lfx2/copy-style/mask/kill-e2e)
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

### P3-08 Bevel & Emboss (approximate)
| Piece | Status |
|-------|--------|
| `set_layer_style_preset_params` bevel + patternOverlay | LIVE (Smooth only) |
| Layer Style dialog tabs | bevelEmboss + patternOverlay |
| lfx2 `ebbl` shallow map | technique forced smooth |

### Exit #1 / P3-28 lfx2 shallow
| Piece | Status |
|-------|--------|
| `lfx2Style.ts` | DrSh/IrSh/OrGl/IrGl/SoFi/FrFX/ChFX/ebbl/pattern |
| Prefer `psyS`; fallback lfx2 | LIVE |
| Raw lfx2 in PreserveBag | re-emit |
| ±2/255 vs PS | open (PSYCLONE_STYLE_GOLDENS) |

### Exit #9 Electron kill e2e
| Piece | Status |
|-------|--------|
| FS recoveryKillE2e | 5 tests |
| Process GUI kill | open |

### Exit #3 interactive matrix
| Piece | Status |
|-------|--------|
| Multi-scenario + doc-cache ROI p50 | scaffold |
| Product wasm wall-clock | not measured |

### Mask dens/feath + P3-07 copy style
| Piece | Status |
|-------|--------|
| Layers sliders + open path | LIVE |
| styleClipboard Copy/Paste/Clear | LIVE |

### Fixture OOM guard
| Piece | Status |
|-------|--------|
| head-only sniff; full decode ≤8 MiB | LIVE |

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
4. Phase 4 after exit honesty

## Verify

```powershell
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
