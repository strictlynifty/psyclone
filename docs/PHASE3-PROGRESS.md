# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md`

## Resume

```
SHIPPED: P3-25 float panel chrome (drag/redock/dock order);
P3-18 Warp Text + Type Mask; P3-21 Transform Selection;
P3-24 channels isolate/visibility/load-sel/alpha+spot;
P3-19 Adjustments menu Posterize/Threshold display + Desaturate/Equalize.
Undo rules still critical — do not reopen openDocument on undo.
NEXT: live type/vector layers, full-res posterize kernel, harvest, lcms2.
Deploy: ps.strictlynifty.xyz
```

## Status

| Area | Status |
|------|--------|
| **P3-09/10 SO** | source · placement · smart filters · mask |
| **P3-13 Shapes** | **tool LIVE** · LiveShape constructors · raster bake |
| **P3-15…18 Type** | point/paragraph · Character/Paragraph · **Warp** · **Type Mask** · work path |
| **P3-19 Adjust** | display posterize/threshold · desaturate · equalize · filter stack prior |
| **P3-21/22** | Magnetic · Quick Select · Bg Eraser · Heal · **Transform Selection** |
| **P3-24 Channels** | isolate · eye · load-as-sel · alpha/spot rows · present filters |
| **P3-25 Dock** | DockModel · workspaces · **float chrome LIVE** |
| **P3-27** | harvest --strict |

## Tests

ui: 166 (incl. textWarp + dock float helpers) · harvest · wasm when PATH allows
