# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (FT rotation + content bounds + align)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs. Memory + main history recover condensed context. No need to re-prompt every few minutes.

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
| Full FlattenRgba → doc cache | Seed, styles, large dirty, Move/FT/align |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Tools

| Tool | Use |
|------|-----|
| Move (V) | Layer translate |
| **Free Transform (Ctrl+T)** | Tight **content bounds** · scale handles · **rotate (pink)** · Enter/Esc |
| Type (T) | Point click · paragraph drag-box wrap |
| Pen / Direct Select | Bézier + edit + stroke |
| Paths | Stash A · Union/Sub/Intersect · Stroke |
| **Layer ▸ Align** | Left/HCenter/Right/Top/VCenter/Bottom to canvas |
| Layer Style | params + color + merge |
| Hand/Zoom | cache blit |

---

## Protocol

1. `TransformPaintLayer.rotation_deg` + affine sample  
2. `Query::LayerContentBounds` tight alpha AABB  
3. Align uses bounds + `TranslatePaintLayer`  
4. Free Transform preview rotates canvas transform  

---

## Next

1. Multi-layer align/distribute  
2. Smart objects depth  
3. PSD Tier 3 writer  
4. Bilinear FT resample  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
