# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (paragraph type · path booleans · Free Transform)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator note:** Prefer long autonomous runs; memory files + main history are the recovery path when context condenses. Do not re-prompt every few minutes unless blocked.

---

## Session rule

Phase-scale chunks (~⅓–majority critical path). Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## Present

| Path | When |
|------|------|
| Full FlattenRgba → doc cache | Seed, styles, large dirty, Move/FT commit |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Tools (testable)

| Tool | Keys / use |
|------|------------|
| Move (V) | Drag layer translate |
| **Free Transform** | **Ctrl+T** · handles · Enter/Esc · `TransformPaintLayer` |
| Type (T) | click = point · **drag = paragraph box wrap** · Ctrl+Enter |
| Pen (P) / Direct Select (A) | Bézier + edit |
| Paths | Stash A · Union/Subtract/Intersect · Stroke |
| Layer Style | params + color + merge stack |
| Hand/Zoom | cache blit |

---

## Protocol

1. `TranslatePaintLayer` / `TransformPaintLayer` / `WorkPathBoolean`  
2. `SetPaintLayerStyle.merge` multi-effect  
3. `LoadLayerPixels.source_over`  
4. Free Transform: hide layer basemap + thumb + handle drag; nearest-neighbour resample  

---

## Next

1. Free Transform rotation + tight alpha bounds  
2. Align/distribute  
3. Smart objects depth  
4. PSD Tier 3 writer depth  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
