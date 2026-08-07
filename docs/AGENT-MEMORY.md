# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Hand pan: cache blit, no FlattenRgba; session scope rule)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## Session operating rule (operator feedback — binding)

**Plans in `09` are phase-scoped, not session-scoped.** Task IDs (`P3-15`, …) are work items inside a phase; they are **not** an invitation to stop after one thin slice and expose half-wired UI for testing.

| Do | Don't |
|----|--------|
| Land ~⅓–majority of a phase critical path per session | Ship “Type panel only” then invite test of a toolbar that has no tool |
| Mockup toolbar tools = tool + enough behaviour to exercise | Settings-only first for something that is a tool in the mockup |
| Batch related work (Type tool+panel+stamp+fonts; Pen+paths+trails) | Thin multi-feature drips that force mid-feature feedback |
| Fix present/interaction lag before more chrome | Add tools while Hand still plays back a 1s drag over minutes |

Operator note: feedback often arrives mid-slice because the live site *looks* complete (toolbar icon present). Prefer holding deploy of incomplete tool chrome until the chunk is testable, or ship behind a coherent vertical slice.

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

---

## 2. Present architecture (critical)

| Path | When | Work |
|------|------|------|
| **FlattenRgba → doc cache** | Pixel change (stroke end, seed, filter, layer reorder) | Core query once |
| **blitDocCacheToViewport** | Pan / zoom / Hand drag | Sync GPU-less blit only |

**Never** subscribe AppShell to `view` with FlattenRgba. That queued multi-minute Hand lag.

Files: `viewPresent.ts`, `coreFlattenToCanvas` updates cache, AppShell splits effects.

---

## 3. Demo stack

Background · Sky (upper band) · **Layer 1** (active). Fwd/Back reorder.

---

## 4. Tools

Brush (basemap mid-stroke) · Pen (basemap rubber-band) · Type tool (stamp on click) · Hand (cache pan) · Zoom

---

## 5. Type / fonts

rustybuzz · host font list · Type panel settings · Type **tool** stamps pixels. Live type layer = later.

---

## 6. Next (wide phase chunks)

1. **Type chunk:** caret edit, LFA → rustybuzz, better place UX  
2. **Vector chunk:** Pen Bézier, Paths panel sync  
3. **Composite chunk:** clip/stack tests, dirty-rect present  
4. P2-36 chrome split  

## 7. Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
