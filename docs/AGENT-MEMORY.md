# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (dirty-ROI present + style params + Type options bar)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · mockup/ · task IDs from docs/09 §4

---

## Session operating rule (operator feedback — binding)

**Plans in `09` are phase-scoped, not session-scoped.** Prefer ~⅓–majority of a phase critical path per session. Mockup toolbar tools ship as tool + enough behaviour to test. Never FlattenRgba on pan.

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

---

## 2. Present architecture (critical)

| Path | When | Work |
|------|------|------|
| **FlattenRgba full → doc cache** | Seed, style apply, large dirty, cold cache | Full composite |
| **FlattenRgba dirty ROI → patch cache** | Stroke end etc. when dirty &lt; ~45% of frame + cache warm | ROI + `patchDocCacheRoi` |
| **blitDocCacheToViewport** | Pan / zoom / Hand | Sync blit only |

Files: `viewPresent.ts` (cache + patch), `coreFlattenToCanvas` (`preferDirty`), `WorkspaceInfo.dirty`, AppShell view split.

---

## 3. Demo stack

Background · Sky · **Layer 1** (active). Fwd/Back reorder.

---

## 4. Tools

| Tool | Behaviour |
|------|-----------|
| Brush | basemap mid-stroke; EndStroke + dirty-prefer Flatten |
| Type | modal caret · Ctrl+Enter → new layer; **options bar** family/size/seed |
| Pen | Bézier drag · Paths list |
| Hand / Zoom | cache blit |
| Layer Style | dialog + **distance/size/opacity** → `SetPaintLayerStyle` |

---

## 5. Type / vector / styles

| ID | State |
|----|--------|
| P3-17 Type | LIVE modal + options bar |
| P3-12 Pen | LIVE Bézier |
| P3-07 styles | LIVE presets + param overrides |
| Dirty present | LIVE preferDirty path |

**Decisions:** Type → new layer; style exterior → full flatten (`preferDirty: false`); ROI pad 48px for styles/fringe.

---

## 6. Next wide chunks

1. Type IME / selection range / paragraph box  
2. Direct Selection + path stroke UI  
3. Style color picker + multi-effect stack  
4. P2-36 chrome split  
5. More P3-19 adjustments if UI gaps remain  

## 7. Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast   # after Rust
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
