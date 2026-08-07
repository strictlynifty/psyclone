# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3 float chrome + warp + type mask + transform selection + channels)  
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
| **Never** on undo | `openDocument` / `mirrorFromCoreLayers` — wiped blends, names, size UX |
| **Never** on undo | `replace_document_with_layers` in wasm (generic Layer N + norm) |
| Empty stack | Status only: “Nothing to undo/redo” — no structural change |
| Size patch | Only if workspace W/H actually changed (crop/resize) |
| Package | Must store real opacity/blend/visible per layer |
| **Clear stack** | On `ResetPaintWorkspace` (PSD open / New) and `ImportPsy` — never undo across files |
| After undo | Re-apply mirror blend/opacity/vis onto paint host (structure fidelity) |
| Register | `registerOrReplaceCommand` for edit.undo/redo so stubs cannot win |

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This batch (2026-08-07)

### Docking (**P3-25**) — float chrome LIVE
| Piece | Status |
|-------|--------|
| DockModel | floatPanel / redockPanel / setFloatPosition / ensureDockPanels |
| PanelHost | Tab order from dock model · **⧉ float** · double-click float · drag float header · redock |
| Persist | `sessionStorage` key `psy.dock` |
| Workspace | Window ▸ Workspace capture / reset (existing) |

### Type (**P3-18**)
| Piece | Status |
|-------|--------|
| Warp Text | `tools/type/textWarp.ts` · styles arc/wave/bulge/flag/rise/fish + bend% · applied in `rasterizeTextRgba` |
| Type Mask | `typeToolSettings.typeMask` · commit → selection AABB of glyph alpha (no layer, no openDocument) |
| UI | Type panel: warp select, bend, type-mask checkbox · Type menu cycle/warp + type-mask mode |

### Transform Selection (**P3-21**)
| Piece | Status |
|-------|--------|
| Command | `select.transformSelection` (Select menu) |
| Session | `useTransformSelection.ts` — drag handles, Enter/Esc, `SetSelectionRect` |

### Channels (**P3-24**)
| Piece | Status |
|-------|--------|
| Isolate | Click channel name → present-path R/G/B/A isolate (`channelPresent` + `viewPresent`) |
| Eye | Visibility zeros hidden RGB components on present |
| + Alpha / + Spot | Structure rows (no pixels in React) |
| Load as selection | Alpha → transparency; R/G/B → colour-range approx |
| Solo / Show RGB | Channel toolbar |

### Adjustments (**P3-19**)
| Piece | Status |
|-------|--------|
| Posterize / Threshold | Image ▸ Adjustments · display LUT present (not LayerThumb rewrite) |
| Desaturate / Equalize | Active-layer paint filters |

### History snapshots (**P3-26** UI)
| Piece | Status |
|-------|--------|
| Make Snapshot | History panel · `coreExportPsy` → in-memory pin (max 12) |
| Restore | `coreImportPsy` + size patch only if W/H changed · **no** structure wipe |
| Module | `history/paintSnapshots.ts` (bytes not in React/Zustand) |

### Options bar Type
| Piece | Status |
|-------|--------|
| Type Mask checkbox | options-type-mask |
| Warp select | options-type-warp |

---

## Type (**P3-15…18**) prior

| Piece | Status |
|-------|--------|
| Point + paragraph box | LIVE (Type tool T) |
| Character / Paragraph panels | LIVE |
| Raster commit | Honours align, leading, tracking, faux styles + **warp** |

## Shapes (**P3-13**) prior — LIVE

## Prior live (still)

SO placement · smart filters+mask · heal family · magnetic/quick select · bg eraser · harvest · undo harden

## Next

1. Live type layers (not raster bake) / rustybuzz face load in paint path  
2. Vector shape layers in document model (not only raster bake)  
3. Paint-filter **posterize/threshold** kernels (full-res destructive)  
4. Harvest corpus keys from real PSDs · path booleans depth  
5. P3-23 colour management (lcms2/wasm risk) when ready  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
