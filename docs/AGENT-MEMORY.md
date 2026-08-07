# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-22 heal family + Patch + SO/distribute/bilinear)  
**Tip:** `git log -1` · branch `main` · tip should mention heal/patch  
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

## Tools / ops (this arc)

| Item | Notes |
|------|--------|
| Move / Free Transform | scale · rotate · **bilinear** |
| Type · Pen · Paths | point/paragraph · booleans · ↔selection |
| Align / Distribute | multi-select Ctrl-click |
| Smart Object | Convert · via Copy · Rasterize · smartFilters record |
| **Spot Healing** | drag · proximity |
| **Healing Brush** | Alt-source · mean-color match |
| **Red Eye** | click |
| **Patch Selection** | Edit menu ←/↑/→ offsets · needs selection |
| Layer Style | multi-effect |

## Protocol paint-host

`SpotHealDab` · `HealDab` · `RedEyeDab` · `PatchSelection` · `TransformPaintLayer` · `LayerContentBounds`

## Next

1. P3-09 SO source isolation  
2. P3-10 smart-filter mask UI (non-destructive re-eval)  
3. P3-27 descriptor harvest CI  
4. Magnetic lasso / quick select polish  
5. Note: local `cargo test` may hit Windows Application Control (os error 4551) on some test bins — wasm-pack still builds

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
