# Phase 3 progress — agent handoff

> Resume: `CLAUDE.md` + `_SPINE.md` + `PHASE1-PROGRESS.md` + `PHASE2-PROGRESS.md` + this file.  
> Task IDs from `09` section 4 Phase 3 only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Tip:** see `git log -1`

## Resume prompt

```
Read docs/AGENT-MEMORY.md, docs/PHASE3-PROGRESS.md, CLAUDE.md, docs/_SPINE.md.
Phase 3 core wave through P3-14 + style apply + P3-19 partial adjustments.
NEXT: P3-15 type (rustybuzz — ADR-025), P3-20 filters, P3-21 advanced select,
  P3-25 docking, P3-27 descriptor writer, wire styles into GPU leaf composite path.
```

## Status

| ID | Status | Notes |
|---|---|---|
| P3-01 layer-style engine | **DONE** | LayerStyle model, render_order, fill vs opacity |
| P3-02 effect expansion | **DONE** | style/expand + DirtySet::expand_layer_style |
| P3-03 Drop/Inner Shadow | **DONE** | threshold-blur, knock-out |
| P3-04 Outer/Inner Glow | **DONE** | softer/precise |
| P3-05 Overlays + Satin | **DONE** | colour/gradient/pattern + satin |
| P3-06 Stroke SDF | **DONE** | outside/inside/center |
| P3-07 Global Light + dialog | **CORE+UI scaffold** | ops.rs + LayerStyleDialog.tsx |
| P3-08 Bevel Smooth | **DONE** | Chisel not rendered |
| P3-09 Smart object | **DONE** | model + store + LayerBody::SmartObject |
| P3-10 Smart-filter stack | **DONE** | one shared mask |
| P3-11 Path engine | **DONE** | flatten/hit/boolean scaffold |
| P3-12 Pen tools | **UI scaffold** | packages/ui/src/tools/pen |
| P3-13 Shape layers | **DONE** | live rect/ellipse/polygon/line + stroke opts |
| P3-14 Path↔selection | **DONE** | CoverageBuffer convert + PathsPanel |
| P3-15 Type stub | **STUB** | text/mod.rs shape_stub; rustybuzz deferred ADR-025 |
| P3-19 Adjustments | **PARTIAL** | Posterize/Threshold/GradientMap/PhotoFilter/Equalize/ChannelMixer |
| P3-20 Filters | **PARTIAL** | Box/Motion/Median/Emboss/Edges/Solarize/Max/Min/Offset/Mosaic |
| P3-21 Advanced select | **PARTIAL** | colour range, grow/contract/border/smooth |
| P3-22…P3-31 | pending | |

## Key paths

```
crates/psyclone-core/src/style/*          # P3-01…08 + apply_layer_style_rgba8
crates/psyclone-core/src/document/smartobject.rs
crates/psyclone-core/src/filters/stack.rs
crates/psyclone-core/src/vector/{path,shape,convert}.rs
packages/ui/src/tools/pen/
packages/ui/src/panels/style/LayerStyleDialog.tsx
packages/ui/src/panels/paths/PathsPanel.tsx
```

## Verification

```
cargo test -p psyclone-core --lib          # 181+ passed
cargo clippy -p psyclone-core --all-targets -- -D warnings
```

## Honest depth notes

- Style apply is CPU helper — not yet in GPU composite leaf graph.
- Path booleans are AABB robust approximations.
- Type engine not started (dep gate).
- Equalize is identity at sample level; needs histogram path for full image equalize.

## Escalations

None blocking. P3-15 will need ADR-025 review before adding rustybuzz.