# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Type modal P3-17 + Pen Bézier P3-12; Hand cache present)  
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
| **FlattenRgba → doc cache** | Pixel change (stroke end, seed, filter, layer reorder, type commit) | Core query once |
| **blitDocCacheToViewport** | Pan / zoom / Hand drag | Sync GPU-less blit only |

**Never** subscribe AppShell to `view` with FlattenRgba. That queued multi-minute Hand lag.

Files: `viewPresent.ts`, `coreFlattenToCanvas` updates cache, AppShell splits effects, `useViewTools` rAF pan.

---

## 3. Demo stack

Background · Sky (upper band) · **Layer 1** (active). Fwd/Back reorder.

---

## 4. Tools (testable slices)

| Tool | Behaviour |
|------|-----------|
| Brush | basemap mid-stroke; EndStroke + Flatten |
| **Type (T)** | click → modal caret · type · Enter=newline · **Ctrl+Enter commit** → **new** raster layer · Esc cancel |
| **Pen** | click corner / **drag smooth Bézier** · Enter/dbl-click close → flatten → work path → selection · Paths panel row |
| Hand | doc-cache blit only |
| Zoom | cache blit |

---

## 5. Type / fonts / vector

| ID | State |
|----|--------|
| P3-15 rustybuzz | LIVE core shape API (face blob optional) |
| P3-16 host fonts | LIVE enumerate (+ LFA when allowed) |
| P3-17 Type tool | **LIVE** modal place+edit+commit (CSS raster, not live type layer) |
| P3-18 Type panel | LIVE feeds settings + activate tool |
| P3-12 Pen | **LIVE** Bézier click-drag + flatten polyline to core |
| P3-14 Paths | panel + work path; Pen emits list row via `pathEvents` |

**Decisions:** Type commits onto a **new empty layer** so `LoadLayerPixels` replace does not wipe strokes (source-over load is a later protocol option). Glyph raster is host canvas for now; core rustybuzz advances when font bytes available.

---

## 6. Layer styles (paint host)

Presets on FlattenRgba via `SetPaintLayerStyle`: dropShadow, **innerShadow**, outerGlow, **innerGlow**, stroke, colorOverlay, **gradientOverlay**, **satin**. Dialog lists only live effects.

## 7. Next (wide phase chunks)

1. **Type part 2:** IME, selection range, paragraph box drag, face-blob shape in stamp  
2. **Vector:** Direct Selection, path booleans in UI, stroke on path  
3. **Composite:** dirty-rect present ROI; clip/stack golden tests  
4. Style param sliders (distance/size/opacity) not only presets  
5. P2-36 chrome split still optional  

## 8. Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
# after Rust paint/style changes:
npx pnpm@10 build:wasm:fast
node tools/web-deploy.mjs
git push origin main
```
