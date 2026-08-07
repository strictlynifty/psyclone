# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md`

## Resume

```
Shipped: multi-select layers + distribute H/V, Convert to Smart Object (mirror),
bilinear Free Transform resample + unit tests.
NEXT: deepen P3-09 smart objects (blob/source), smart filters P3-10, PSD Tier3 writer P3-27.
Deploy: ps.strictlynifty.xyz
```

## Status

| Area | Status |
|------|--------|
| P2-27 Free Transform | **scale + rotation + bilinear** + tight bounds |
| Align | 6 canvas align · multi-select |
| Distribute | H/V centers · ≥3 layers · `distribute.ts` |
| Multi-select | Ctrl/Cmd-click Layers · `selectedLayerIds` |
| Smart Object | **Convert** UI tag (`smartObject` kind + ▣) — not full P3-09 yet |
| Type | point + paragraph box |
| Path booleans | LIVE |
| Move | LIVE |
| Layer styles | multi-effect merge LIVE |

## Tests

ui **134** (incl. distribute) · core `sample_rgba_bilinear_*` + transform_*
