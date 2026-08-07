# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (multi-select distribute · SO convert · bilinear FT)  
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
| **Free Transform (Ctrl+T)** | Tight content bounds · scale · **rotate** · **bilinear** resample · Enter/Esc |
| Type (T) | Point click · paragraph drag-box wrap |
| Pen / Direct Select | Bézier + edit + stroke |
| Paths | Stash A · Union/Sub/Intersect · Stroke |
| **Layer ▸ Align** | 6 axes; multi-select (Ctrl-click Layers) |
| **Layer ▸ Distribute H/V** | ≥3 selected pixel/SO layers; pure math in `ui/src/layers/distribute.ts` |
| **Convert to Smart Object** | Mirror `kind: smartObject` + badge ▣ (pixels stay in paint tiles; P3-09 blob later) |
| Layer Style | params + color + merge |
| Hand/Zoom | cache blit |

---

## Protocol / core

1. `TransformPaintLayer` + `rotation_deg` · `transform_layer_affine` uses **`sample_rgba_bilinear`**
2. `Query::LayerContentBounds` tight alpha AABB
3. Align/distribute: bounds + `TranslatePaintLayer` per selected id
4. Session: `selectedLayerIds` · `toggleLayerSelected` · `setSelectedLayerIds`

---

## Next (ordered)

1. **P3-09 deepen** — embed blob/source store on convert; New Smart Object via Copy; place linked
2. **P3-10** smart-filter stack (needs P3-09)
3. **P3-27** PSD descriptor writer (Tier 3)
4. Type Character/Paragraph panels polish · path↔selection · remaining P3 filters/adjust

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
