# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-14 vector mask retain · P3-12 freeform/curvature · named paths)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This batch (2026-08-07)

### P3-14 Vector mask (stronger)
| Piece | Status |
|-------|--------|
| `work_path_to_layer_mask` atomic op | LIVE |
| Retained `layer_vector_paths` + re-rasterize | LIVE |
| Commands `WorkPathToLayerMask` / `RerasterizeVectorMask` | LIVE |
| UI uses atomic path (not sel two-step) | LIVE |

### P3-12 Pen family
| Piece | Status |
|-------|--------|
| Freeform Pen (drag sample + spacing residual) | LIVE toolbar |
| Curvature Pen (auto-smooth handles) | LIVE toolbar |
| Named path library save/list/load | LIVE Paths panel **Save Path** |

### Prior still true
P3-13 stroke · .cube LUT · P3-25 workspaces · Auto* · Smart Sharpen · exit #3/#11

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS fonts · #9 packaged kill

## Tests
core: **447** · ui: **327**

## Still open
1. PSYCLONE_STYLE_GOLDENS
2. True live vector mask (non-raster) composite
3. EngineData full grammar (P4)
4. Packaged GUI taskkill
