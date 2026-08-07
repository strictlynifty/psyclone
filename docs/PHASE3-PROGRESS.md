# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md`

## Resume

```
FIXED (again, harder): Undo cleared across PSD open; never openDocument;
re-apply mirror blends after paint restore; registerOrReplace undo handlers.
Hard-refresh deploy if still seeing old behaviour.
NEXT: live type/vector layers, float panels, harvest corpus.
Deploy: ps.strictlynifty.xyz
```

## Status

| Area | Status |
|------|--------|
| **P3-09/10 SO** | source · placement · smart filters · mask |
| **P3-13 Shapes** | **tool LIVE** · LiveShape constructors · raster bake |
| **P3-15…18 Type** | point/paragraph · **Character/Paragraph panels** · work path |
| **P3-21/22** | Magnetic · Quick Select · Bg Eraser · Heal family |
| **P3-27** | harvest --strict |

## Tests

ui (type + shapeRaster) · harvest · wasm
