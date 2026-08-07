# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Spot Healing · SO stack · bilinear FT · distribute)  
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
| Full FlattenRgba → doc cache | Seed, styles, Move/FT/align/distribute/heal |
| Dirty ROI → patchDocCacheRoi | Stroke when dirty &lt;~45% + warm |
| blitDocCacheToViewport | Hand/zoom |

---

## Tools / ops (shipped this arc)

| Item | Notes |
|------|--------|
| Move / Free Transform | Translate · scale · rotate · **bilinear** |
| Type · Pen · Paths | Point/paragraph · Bézier · booleans · ↔selection |
| Align / Distribute | Multi-select Ctrl-click Layers |
| Smart Object | Convert · via Copy · Rasterize · Convert for Smart Filters · `smartObjectId` + `smartFilters[]` |
| Filters on SO | Bake + record stack (P3-10 partial) |
| **Spot Healing** | Toolbar + `SpotHealDab` · proximity match · brush size · residual spacing |
| **Healing Brush** | Alt-source + `HealDab` (mean-color / Poisson-lite) |
| **Red Eye** | Click + `RedEyeDab` |
| Layer Style | multi-effect merge |

---

## Protocol (paint host)

- `TransformPaintLayer` + bilinear sample  
- `LayerContentBounds`  
- `SpotHealDab` · `HealDab` · `RedEyeDab`  
- Clone / Smudge / Translate as before  

## Key files

- `ui/src/layers/{distribute,smartFilters}.ts`  
- `ui/src/viewport/useSpotHealTool.ts`  
- `paint/session.rs` · `paint/heal.rs`  
- `psd-ts/descriptor/write.ts` KEY_OSTYPE_TABLE + round-trip tests  

---

## Next

1. P3-09 SO **source isolation** (re-eval FT/filters from blob)  
2. P3-10 shared smart-filter mask + non-destructive re-open  
3. P3-22 Healing Brush (source offset) + Patch + Red Eye UI  
4. P3-27 descriptor harvest CI grow to 100% corpus keys  
5. Type panels / P3-21 magnetic lasso polish  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
cargo test -p psyclone-core spot_heal
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
