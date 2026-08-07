# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Undo/Redo fix — no mirror clobber)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs / large phase chunks. Memory + main recover context.

---

## Session rule

Phase-scale chunks (not thin slices). Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Undo / Redo (**critical**)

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

## Type (**P3-15…18**)

| Piece | Status |
|-------|--------|
| Point + paragraph box | LIVE (Type tool T) |
| Character panel | Family/size/leading/tracking/bold/italic/all caps/AA → `typeToolSettings` |
| Paragraph panel | Align + first-line indent |
| Raster commit | Honours align, leading, tracking, faux styles |
| Type ▸ Create Work Path | Sample box polyline → work path |

## Shapes (**P3-13**)

| Piece | Status |
|-------|--------|
| Shape tool | Toolbar · rect / ellipse / **polygon** / line |
| Options | Fill / Stroke / width / dash · Shift constrains |
| Commit | New paint layer via canvas rasterize + LoadLayerPixels |
| Core `LiveShape` | rect/ellipse/line/polygon path builders |

## Docking (**P3-25**)

| Piece | Status |
|-------|--------|
| DockModel | zones, capture/apply workspace, serialize |
| Window ▸ Workspace | New Workspace from Current Dock · Reset Dock |
| PanelHost | Still tab strip (float chrome later) |

## Prior live (still)

SO placement · smart filters+mask · heal family · magnetic/quick select · bg eraser · harvest

## Next

1. Live type layers (not raster bake) / rustybuzz face load in paint path  
2. Vector shape layers in document model (not only raster bake)  
3. Float panel chrome from DockModel  
4. Harvest corpus keys from real PSDs · Channels depth  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
