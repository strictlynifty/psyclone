# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (web favicon + tool icons from design-mockup)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` ; `node tools/web-deploy.mjs` |

---

## 2. Scope

Budget ≠ plan rewrite · No decorative UI · Free path until public release · P2-39 deferred · Rule 2 · User fixtures gitignored  

### Brand / mockups (honest)

| Path | Role |
|------|------|
| `design-mockup/` | **Brand source** — logo, `icons.jpg` sheet, UI photos |
| `mockup/` | **HTML/spec mockups** + screenshots (layout reference, not runtime assets) |
| Desktop icons | `tools/release/generate-icons.ps1` → `apps/desktop/build/` |
| Web icons | same logo → `apps/web/public/favicon*` + toolbar from sheet/SVG |

**Before 2026-08-07:** web had **no favicon**; toolbar was **letter stand-ins**.  
**Now:** favicon + wordmark logo + tool icons (sheet slices + SVG). Full chrome still not a pixel-perfect port of `mockup/*.html`.

---

## 3. Live tools

Brush · **Pencil** (hardness 100) · Eraser · **Clone** (Alt-source) · **Smudge** · Bucket · Wand · Gradient · Eyedropper · Marquee · Ellipse · Lasso · Hand · Zoom  

### Selection
Core A8 mask + **SelectionContour** query · **marching ants** overlay (animated dashes, 50k budget) · feather/expand/invert/… · soft fill  

### Paint / image
Clone stamp dabs (batched) · Smudge segments · Gradient · Flip/rotate/resize · Dodge/burn · Merge/flatten · Undo/redo snapshots · many filters  

### GPU present (P2-09 / P3-19)
`setPresentDisplayLut(kind, param)` — **invert | posterize | threshold | none** packs into 256×1 TEXTURE1  

### Panels
Layers · Channels · History  

---

## 4. Protocol (new this pass)

- Query `SelectionContour` → `{ segments: f32[], empty_warning }`  
- `CloneStampDab` · `SmudgeSegment`  

---

## 5. Verify

```powershell
cargo test -p psyclone-core --lib paint::session   # 31+
npx pnpm@10 --filter @psyclone/gpu test            # 32
npx pnpm@10 --filter @psyclone/ui test             # 115
```

---

## 6. Next

1. Composite document pixels through GPU lut.wgsl (not only probe clear)  
2. P2-36 chrome WebContentsView  
3. Type (rustybuzz ADR-025 blocked)  
4. Full HistoryLog UI (not only snapshot undo)  

## 7. Traps

- Ants are doc-space segments mapped to view; re-query on selection change  
- Clone/smudge multi-dab batch = one undo snapshot  
- Rule 2: contour/mask stay core-side  
