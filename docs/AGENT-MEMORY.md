# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (SO via copy / rasterize / smart-filter stack)  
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
| Full FlattenRgba → doc cache | Seed, styles, large dirty, Move/FT/align/distribute |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Tools / Layer ops (shipped)

| Item | Use |
|------|-----|
| Move (V) | Layer translate |
| **Free Transform (Ctrl+T)** | Tight content bounds · scale · rotate · **bilinear** · Enter/Esc |
| Type (T) | Point · paragraph drag-box |
| Pen / Direct Select | Bézier + edit + stroke |
| Paths | Stash A · Union/Sub/Intersect · Stroke · path↔selection |
| **Layer ▸ Align / Distribute** | Multi-select Ctrl-click · H/V distribute ≥3 |
| **Convert to Smart Object** | `kind: smartObject` + `smartObjectId` + ▣ badge |
| **New Smart Object via Copy** | New content id (not instance) + tile dup |
| **Rasterize Smart Object** | → pixel; clears SO meta |
| **Convert for Smart Filters** | SO + empty `smartFilters` stack |
| Filters on SO | Bake tiles **and** push to `smartFilters` (P3-10 record; source isolation TBD) |
| Layer Style | multi-effect merge |
| Hand/Zoom | cache blit |

---

## Protocol / core

1. `TransformPaintLayer` + bilinear `sample_rgba_bilinear`
2. `Query::LayerContentBounds`
3. Align/distribute via bounds + translate
4. Session: `selectedLayerIds`, `MirrorLayer.smartObjectId`, `smartFilters[]`

## Files of note

- `packages/ui/src/layers/distribute.ts`, `smartFilters.ts`
- `packages/ui-state/.../documentMirror.ts` — SO fields
- `registerAll.ts` — SO + filter stack routing

---

## Next (ordered)

1. **P3-09 blob** — isolate SO source pixels (side store / query) so FT/filters re-render from source  
2. **P3-10** shared smart-filter mask + UI panel reorder/toggle without re-bake  
3. **P3-27** PSD descriptor writer  
4. Type Character/Paragraph polish · remaining advanced select (P3-21)

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
cargo test -p psyclone-core bilinear
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
