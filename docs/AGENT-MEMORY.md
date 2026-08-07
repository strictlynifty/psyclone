# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Type tool stamp + Pen basemap + layer Fwd/Back)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Remote | `https://github.com/strictlynifty/psyclone.git` |

Hard-refresh after deploy. Boot: Seeding… → Ready.

---

## 2. Demo stack (bottom → top)

| Layer | Role |
|-------|------|
| Background | Paper — underpaint under Sky |
| Sky | Soft upper band |
| **Layer 1** | Default active — paint here to always see strokes |

**Reorder:** Layers footer **Fwd** / **Back** (mirror + core). Status reports success/fail.

**Stack rule:** Paint on Layer 1 is above Sky. Background is under Sky.

---

## 3. Tools

| Tool | Behaviour |
|------|-----------|
| Brush etc. | Mid-stroke basemap preview; Flatten on up |
| **Pen** | Click anchors; basemap redraw each move (no trail); Enter/dblclick → path + selection |
| **Type (T)** | Toolbar tool — click canvas stamps raster text from Type panel settings onto **active layer** |

Type **panel** = settings only. Type **tool** = place on canvas. Not live type layers yet (pixels baked).

---

## 4. Type stack

rustybuzz core · host font list · panel · **tool stamp MVP** · next: live type layer / LFA face bytes

---

## 5. Next

1. Type on-canvas caret (P3-17 deeper)  
2. Pen Bézier handles  
3. RMW text onto painted layers (today stamp can replace bbox region)  
4. P2-36 chrome split  
