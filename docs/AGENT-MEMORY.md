# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (mega batch: selection ops, gradient, transform, history)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy

| Item | Value |
|------|--------|
| Public | **https://ps.strictlynifty.xyz** |
| Deploy | `npx pnpm@10 --filter @psyclone/web build` then `node tools/web-deploy.mjs` |

---

## 2. Scope (do not re-litigate)

Budget ≠ plan rewrite · No decorative UI · Free path until public release · P2-39 signing deferred · Rule 2 no pixels in React · User fixtures gitignored  

---

## 3. Live shell (web/desktop)

### Tools
Brush · Eraser · Bucket · Wand · **Gradient** · Eyedropper · Marquee · **Ellipse** · **Lasso** · Hand · Zoom  

### Selection (core A8 mask — not React)
- SetSelectionRect / Ellipse / Polygon · Clear · MagicWand · ColourRange · LoadTransparency  
- **ModifySelection**: invert, expand, contract, feather, smooth, grow, border  
- Soft-mask fill (coverage lerp) · Select menu wired to core  

### Image / paint
- Flip H/V · Rotate 90/180 · Resize 50% bilinear  
- Gradient drag (Shift=radial) FG→transparent  
- Dodge/Burn under selection  
- Merge / Flatten · Crop · Undo/Redo snapshots  
- Filters (many) · Layer blend/opacity/clip/reorder  

### Panels
Layers · Channels · **History** (undo/redo + status)  

### Protocol paint commands (subset of new)
`ModifySelection`, `SetSelectionEllipse`, `SetSelectionPolygon`, `SelectLayerTransparency`, `ColourRangeSelect`, `ApplyGradientPaint`, `FlipPaintWorkspace`, `RotatePaintWorkspace`, `ResizePaintWorkspace`, `DodgeBurnPaint`  

---

## 4. Verify

```powershell
cargo test -p psyclone-core --lib paint::session   # 28+
npx pnpm@10 --filter @psyclone/ui test             # 115
npx wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --out-name psyclone_wasm --dev
```

---

## 5. Next

1. Marching ants from mask contour (P2-16)  
2. GPU lut.wgsl present path beyond invert  
3. Clone stamp / smudge tools  
4. P2-36 chrome split  
5. Type (rustybuzz ADR-025)  

## 6. Spine traps

- Selection mask is core-side A8 (Rule 2)  
- Feather uses box-smooth on mask (soft coverage)  
- Undo = `.psy` snapshots not full HistoryLog  
