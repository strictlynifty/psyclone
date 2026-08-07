# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-09 SO source isolation + re-eval filters)  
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
| Full FlattenRgba → doc cache | Seed, styles, Move/FT/align/heal/SO |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Smart objects (**P3-09**)

| Op | Behaviour |
|----|-----------|
| Convert / Convert for Smart Filters | Mirror `smartObject` + **`SnapshotSmartSource`** (full-canvas RGBA body) |
| Filter on SO | Push stack · **`ReevalSmartFilters`** (restore source → apply all enabled) |
| Rasterize | **`ClearSmartSource`** + kind → pixel |
| Duplicate / Via Copy | Core duplicates SO source body with tiles |

**Not yet:** transform-only placement (FT still bakes tiles); shared filter mask; linked SO files.

## Protocol (paint host, recent)

`SnapshotSmartSource` · `RestoreSmartSource` · `ClearSmartSource` · `ReevalSmartFilters`  
`SpotHealDab` · `HealDab` · `RedEyeDab` · `PatchSelection` · bilinear FT · content bounds

## Next

1. P3-10 shared smart-filter mask UI (toggle without bake)  
2. SO transform placement (quad) separate from source  
3. P3-27 descriptor harvest CI  
4. Magnetic lasso / quick select  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
