# Phase 3 progress — agent handoff

> Resume: `CLAUDE.md` + `_SPINE.md` + `PHASE1-PROGRESS.md` + `PHASE2-PROGRESS.md` + this file.  
> Task IDs from `09` section 4 Phase 3 only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`

## Resume prompt

```
Read docs/AGENT-MEMORY.md, docs/PHASE3-PROGRESS.md, CLAUDE.md, docs/_SPINE.md.
Phase 0–2 structural work is largely in place.
Phase 3 wave: P3-01…P3-11 core style/smartobject/filter-stack/path engine landed in Rust.
NEXT: P3-07 UI dialog, P3-12 pen tools, P3-13 shape layers, P3-14 path convert,
  P3-15 type engine, P3-19/20 remaining filters, P3-27 descriptor writer, etc.
```

## Status

| ID | Status | Notes |
|---|---|---|
| P3-01 layer-style engine model | **DONE** | `style/engine.rs` LayerStyle, EffectCommon, render_order, fill_scales_effects |
| P3-02 effect expansion dirty rects | **DONE** | `style/expand.rs` + DirtySet::expand_layer_style; write/read expand per 05 section 8.4 |
| P3-03 Drop/Inner Shadow | **DONE** | threshold-then-blur, Layer Knocks Out, offset |
| P3-04 Outer/Inner Glow | **DONE** | softer/precise, center/edge inner |
| P3-05 Overlays + Satin | **DONE** | colour/gradient/pattern + satin alpha |
| P3-06 Stroke SDF | **DONE** | outside/inside/center band via chamfer SDF |
| P3-07 Global Light + copy/paste style | **CORE DONE** | `style/ops.rs`; UI dialog still pending (`packages/ui/src/panels/style/`) |
| P3-08 Bevel Smooth-only | **DONE** | Chisel not rendered; params preserved |
| P3-09 Smart object embedded | **DONE** | model + store + instancing; LayerBody::SmartObject |
| P3-10 Smart-filter stack | **DONE** | one shared mask; reorder/toggle/params |
| P3-11 Path engine | **DONE** | anchors, flatten, hit-test, bbox boolean property tests |
| P3-12…P3-31 | pending | pen UI, shapes, type, adjustments, docking, PSD tier3, … |

## Key paths

```
crates/psyclone-core/src/style/{mod,engine,expand,shadow,glow,overlay,stroke,ops,bevel}.rs
crates/psyclone-core/src/document/smartobject.rs  (+ Layer.effects, LayerBody::SmartObject)
crates/psyclone-core/src/filters/stack.rs
crates/psyclone-core/src/vector/{mod,path}.rs
crates/psyclone-core/src/composite/dirty.rs  (expand_layer_style)
```

## Verification

```
cargo test -p psyclone-core --lib          # 175 passed
cargo clippy -p psyclone-core --all-targets -- -D warnings
```

## Escalations

None. OQ-05-12 (size→σ) and OQ-05-13 (z-order) remain open as documented; we treat size as σ for expand.

## Depth still thin (honest)

- Effect algorithms are CPU a8/rgba8 helpers — not yet wired into the compositor leaf path (`rasterizeWithEffects`).
- Path booleans are AABB approximations (robust finite output); full Greiner-Hormann later.
- Smart object has no pixel rasterize-from-blob yet.
- P3-07 Layer Style dialog UI not started.