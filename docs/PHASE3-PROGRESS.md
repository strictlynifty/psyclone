# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md`

## Resume

```
AGENT-MEMORY + PHASE3 + CLAUDE + _SPINE + README + mockup/.
Dirty-ROI present, style distance/size/opacity, Type options bar live.
NEXT: Type IME/box, path UI depth, multi-effect styles, chrome split.
Deploy: ps.strictlynifty.xyz
```

## Status

| Area | Status |
|------|--------|
| P3-15..18 Type/fonts | LIVE modal + panel + options bar |
| P3-12 Pen | LIVE Bézier + Paths sync |
| P3-07 styles | LIVE presets + **param sliders** |
| Present | Hand cache + **dirty ROI patch** |
| P3-19/20 filters | many wired via menu |
| P3-01..08 | paint-host depth continuing |

## Decisions

1. Type stamp → new layer.  
2. Style apply forces full flatten.  
3. Stroke present prefers last_dirty when &lt;45% area.  
4. Hand never FlattenRgba.

## Tests

ui 128 · core style_preset + last_dirty
