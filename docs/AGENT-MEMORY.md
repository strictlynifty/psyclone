# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Type IME/select · Direct Select · path stroke · source-over load)  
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
| Full FlattenRgba → doc cache | Seed, styles, large dirty, cold |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm cache |
| blitDocCacheToViewport | Hand/zoom pan |

---

## Tools (testable)

| Tool | Keys / use |
|------|------------|
| Brush | basemap + dirty present |
| **Type (T)** | click caret · type · **Shift+arrows select** · **IME** · Ctrl+Enter commit new layer · source-over load |
| **Pen (P)** | Bézier · close keeps path in `pathSession` |
| **Direct Select (A)** | drag anchors · Enter update work path · **Ctrl+Enter stroke** FG |
| Paths panel | Work Path / Path↔Sel / **Stroke** |
| Layer Style | distance/size/opacity/**color** |
| Hand/Zoom | cache blit |

---

## Protocol / core decisions

1. `LoadLayerPixels.source_over` — type/path stroke; open/decode uses replace.  
2. Type still commits a **new** layer; stamp uses source-over (safe if reused).  
3. Style color via `color_r/g/b` optional on `SetPaintLayerStyle`.  
4. Closed Pen path kept client-side for Direct Select (core has work path polyline only).

---

## Next

1. Move tool (layer translate)  
2. Multi-effect style stack  
3. Paragraph box type  
4. Path booleans UI  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
