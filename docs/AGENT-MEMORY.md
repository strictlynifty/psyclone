# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (wand/merge/flatten/undo + more filters)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README.md · docs/_SPINE.md · CLAUDE.md · task IDs only from docs/09 §4

---

## 1. Deploy (ps.strictlynifty.xyz)

| Item | Value |
|------|--------|
| SSH | Host `vultr` → deploy@155.138.218.247, key `~/.ssh/strictlynifty` |
| App | pm2 name **`ps`** · `127.0.0.1:3001` · `/home/deploy/psyclone-web` |
| Public | **https://ps.strictlynifty.xyz** |

```powershell
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```

---

## 2. Scope decisions (do not re-litigate)

| Decision | Notes |
|----------|--------|
| Budget does not rewrite plan | Free path until public release |
| No decorative UI | Live controls only |
| P2-39 signing | Deferred to public release |
| Paint pixels | Core TileStores only (Rule 2) |
| User fixtures | `tests/fixtures/user/` gitignored media |

---

## 3. Live shell path (what works)

### Tools
Brush · Eraser · Bucket · **Wand** · Eyedropper · Marquee · Hand · Zoom  

### Paint host commands (wasm)
Strokes, Load/Ensure/Remove, Fill (masked), Flood, Dup, Crop, Reorder,  
**SetSelectionRect / ClearSelection / MagicWandSelect**,  
**MergePaintDown / FlattenPaintVisible**,  
**UndoPaint / RedoPaint** (`.psy` snapshot stack, max 12 / ~96 MiB),  
filters (gaussian/box/motion/median/emboss/findEdges/solarize/mosaic/noise/unsharp/highPass/…),  
styles, display LUTs, Import/Export .psy  

### Queries
`Version` · `FlattenRgba` · `ExportPsy` · `WorkspaceInfo` · `LayerThumb` · **`SelectionBounds`**

### UI
- FG colour; Fill (respects mask); Dup; Crop; **Undo/Redo**; Merge  
- Select All/Deselect; marquee → core mask; wand → mask + bounds  
- Layers: eye, opacity, blend 4CC, clip, ↑↓, delete, LayerThumb  
- Filters menu expanded (motion/median/emboss/edges/solarize/mosaic)  

### PSD open
Groups · skip empty vectors · clip-to-base · blend/opacity/visible on paint host  

---

## 4. Toolchain

```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
npx wasm-pack build crates/psyclone-wasm --target web --out-dir ../../packages/core-bindings/wasm --out-name psyclone_wasm --dev
npx pnpm@10 codegen:types
cargo test -p psyclone-core --lib paint::session
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build; node tools/web-deploy.mjs
```

---

## 5. Next ordered work

1. Soft feather / grow-smooth selection (mask ops beyond hard A8)  
2. P2-09 GPU fullscreen lut.wgsl  
3. P2-36 chrome WebContentsView split  
4. Type (rustybuzz ADR-025 blocked)  
5. Non-contiguous wand option UI  

## 6. Spine traps

- Rule 2: no pixels in React/Zustand (selection *mask* is core-side A8)  
- Undo stack is `.psy` packages — not command log (P1-21 full history still separate)  
- Flood/wand temporary full-canvas buffers OK (A3: not retained)  
