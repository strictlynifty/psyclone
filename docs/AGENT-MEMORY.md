# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-10 Smart Filters panel + mask · Magnetic Lasso)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs. Memory + main history recover condensed context.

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
| Full FlattenRgba → doc cache | Seed, styles, Move/FT/heal/SO re-eval |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Smart objects / filters

| Op | Behaviour |
|----|-----------|
| Convert SO | Snapshot source body |
| Filter on SO | Stack + **ReevalSmartFilters** from source |
| **Smart Filters panel** | Toggle · reorder ↑↓ · remove · **Mask from selection** · Clear mask |
| Shared mask | A8 in paint host; re-eval lerps filtered↔source (**one mask for stack**) |
| Rasterize | Clear source + mask |
| Magnetic Lasso | Toolbar · edge snap · Enter close |
| Quick Selection | Toolbar · drag grow by colour · `QuickSelect` |

## Protocol (paint host)

`Snapshot/Restore/ClearSmartSource` · `ReevalSmartFilters`  
`SetSmartFilterMaskFromSelection` · `ClearSmartFilterMask`  
Heal family · Patch · bilinear FT · content bounds

## Key UI files

- `panels/filters/SmartFiltersPanel.tsx`  
- `select/magnetic.ts` · `viewport/useMagneticLassoTool.ts`  

## Next

1. SO transform placement (quad separate from source; FT must not bake source)  
2. P3-27 descriptor harvest CI  
3. Type / shape depth · Background Eraser  
4. Panel docking P3-25 polish  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
