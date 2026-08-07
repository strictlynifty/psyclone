# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07  
**Also read:** `docs/AGENT-MEMORY.md` (present arch, session chunk rule)

## Resume

```
AGENT-MEMORY + PHASE3 + CLAUDE + _SPINE + README.
Phase 0–2 structural IDs done (see PHASE1/2-PROGRESS).
Phase 3 live: styles dialog shell, smart/filter scaffolds, paths, select advanced,
  rustybuzz (P3-15), host fonts (P3-16), Type panel (P3-18),
  Type modal tool (P3-17), Pen Bézier (P3-12) + Paths list sync (P3-14),
  Hand pan = doc-cache blit only (no FlattenRgba), Vibrance/Hue-Sat/etc.
NEXT wide chunks: layer-style paint depth (P3-01+), type IME/box, path UI,
  dirty-rect present, more P3-19/20 filters.
Deploy: ps.strictlynifty.xyz · push main
```

## Status

| Area | Status |
|------|--------|
| P3-15 rustybuzz | **LIVE** core `shape_text` / `shape_frame` |
| P3-16 fonts host | **LIVE** enumerate + LFA optional |
| P3-17 Type tool | **LIVE** modal caret edit, multi-line, Ctrl+Enter → new raster layer |
| P3-18 Type panel | **LIVE** family/size/sample → typeToolSettings |
| P3-12 Pen | **LIVE** corner click + drag smooth handles; flatten → work path |
| P3-14 Paths | panel + rect/sel + Pen `pathEvents` row |
| P3-11 path core | flatten/hit/boolean in Rust |
| P3-19 | Vibrance, Hue/Sat, Gradient Map, B&W, Photo Filter, … |
| P3-21 Select | advanced menu |
| P3-01…08 styles | **LIVE** presets: drop/inner shadow, outer/inner glow, stroke, color/gradient overlay, satin |

## Decisions

1. Type stamp → **new layer** (avoid LoadLayerPixels wiping underlay).
2. Type raster = host canvas metrics; live type layer deferred.
3. Pen Bézier flattened client-side to polyline for existing work-path command.
4. Hand pan never FlattenRgba (viewPresent cache).

## Tests (ui package)

`pnpm --filter @psyclone/ui test` — 125+ (type crop/modal, pen flatten, AppShell, …)
