# Phase 3 progress — agent handoff

> Resume: `CLAUDE.md` + `_SPINE.md` + phase progress docs + `docs/AGENT-MEMORY.md`.  
> Task IDs from `09` section 4 Phase 3 only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Tip:** `git log -1`

## Resume prompt

```
Read docs/AGENT-MEMORY.md, docs/PHASE2-PROGRESS.md, docs/PHASE3-PROGRESS.md,
  CLAUDE.md, docs/_SPINE.md.
Live shell: paint, erase, bucket, eyedropper, marquee+crop, fill, dup,
  layer opacity, LayerThumb, filters, styles, PSD groups/clip/blend.
NEXT: soft selection/feather, GPU lut.wgsl, shell chrome split, type (blocked).
Free path: no paid certs. Redeploy: tools/web-deploy.mjs → ps.strictlynifty.xyz
```

## Status (condensed)

| Band | Status |
|---|---|
| P3-01…08 styles | DONE (CPU); P3-07 dialog → paint host |
| P3-09…14 SO/path/UI | DONE / scaffolds |
| P3-15…18 type | STUB + fallback + tool/panels UI |
| P3-19…21 adj/filter/select | PARTIAL — display LUTs; filters; **select all/deselect/reselect**; rect marquee |
| P3-22 heal | DONE |
| P3-23 CMM | API identity (no lcms2) |
| P3-24…25 channels/dock | P3-24 Channels panel; P3-25 docking scaffold |
| P3-26 journal/snap | DONE |
| P3-27 descriptor write | SCAFFOLD + harvest |
| P3-28 tier3 read | DONE |
| P3-29 modelled write | DONE |
| P3-30 codecs/patterns | TIFF RGB + WebP/GIF sniff |
| P3-31 rasterize | DONE |

## Shell interactivity (2026-08-07 deepening)

User-testable at https://ps.strictlynifty.xyz · desktop after napi:

- Open PSD/PNG/WEBP/GIF → core tiles + FlattenRgba  
- Brush / Eraser / **Bucket** / **Eyedropper** / Marquee / Hand / Zoom  
- FG colour; Fill; Clear layer; Dup layer; **Crop to selection** (Enter)  
- Layer eye + **opacity slider**; **real LayerThumb** from core  
- Select All / Deselect; filters blur/noise/unsharp/highpass/box  
- Layer Style presets; display LUT invert/posterize/threshold  
- Export/Open .psy  

## Escalations

- rustybuzz (P3-15): ADR-025  
- lcms2 wasm (P3-23): ADR-020  
- zune-jpeg / webp/gif crates: ADR-025  
