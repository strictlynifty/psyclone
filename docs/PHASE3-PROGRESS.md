# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md`

## Resume

```
Shipped: multi-select+distribute, bilinear FT, Convert SO + New via Copy +
Rasterize SO + Convert for Smart Filters + smartFilters stack recording on Filter apply.
NEXT: SO source isolation (true non-destructive), smart-filter mask UI, P3-27 descriptor writer.
Deploy: ps.strictlynifty.xyz
```

## Status

| Area | Status |
|------|--------|
| P2-27 Free Transform | scale + rotation + **bilinear** + tight bounds |
| Align / Distribute | multi-select · H/V centers |
| Multi-select | Ctrl/Cmd Layers · `selectedLayerIds` |
| **P3-09 Smart Object** | Convert · via Copy (new id) · instance dup (same id) · Rasterize · id on mirror — **no source blob yet** |
| **P3-10 Smart Filters** | stack on mirror · push on Filter when SO · 12-filter reorder tests · **shared mask + non-destructive re-eval TBD** |
| Type | point + paragraph |
| Path booleans / ↔sel | LIVE |
| Move | LIVE |
| Layer styles | multi-effect merge LIVE |

## Tests

ui **137** (distribute + smartFilters) · core bilinear transform
