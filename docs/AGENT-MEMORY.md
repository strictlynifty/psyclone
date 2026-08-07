# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Move tool + multi-effect style merge)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

---

## Session rule

Phase-scale chunks. Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## Present

| Path | When |
|------|------|
| Full FlattenRgba → doc cache | Seed, styles, large dirty, cold, Move commit |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Tools (testable)

| Tool | Keys / use |
|------|------------|
| **Move (V)** | Drag active layer · basemap without layer + thumb preview · `TranslatePaintLayer` on release |
| Brush | basemap + dirty present |
| Type (T) | modal + IME + select · source-over stamp |
| Pen (P) | Bézier · pathSession |
| Direct Select (A) | anchors · stroke |
| Layer Style | params + color + **merge/add to stack** |
| Hand/Zoom | cache blit |

---

## Protocol decisions

1. `TranslatePaintLayer { layer, dx, dy }` — clips to canvas; undo-pushed once per drag.  
2. `SetPaintLayerStyle.merge` — multi-effect stack (drop shadow + stroke, etc.).  
3. `LoadLayerPixels.source_over` for type/path stroke.  
4. Move preview: hide layer → flatten basemap → LayerThumb overlay during drag.

---

## Next

1. Paragraph box type  
2. Path booleans UI  
3. Free Transform handles on Move  
4. Align/distribute  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
