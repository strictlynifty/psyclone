# Phase 2 progress — agent handoff

> Resume from this file + `CLAUDE.md` + `docs/_SPINE.md` + `docs/PHASE1-PROGRESS.md`.
> Task IDs: `09` §4 Phase 2 table only.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  

---

## 1. Resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/PHASE2-PROGRESS.md.
DONE: P2-01…P2-07 (shell, layers, options, keymap, prefs, widgets, layer ops),
  P2-08/11 adjustment+fill models, P2-12/13 filter framework+kernels,
  P2-19/20 brush engine spacing + tip falloff.
NEXT: P2-09 GPU adjustment kernels, P2-10 Curves editor, P2-14 selection tools,
  P2-21…26 paint tools, P2-27 modal/transform, P2-31…35 PSD write/.psy/export.
Gates: pnpm test + pnpm test:rust + cargo clippy -D warnings
```

## 2. Status

| ID | Status |
|---|---|
| P2-01 AppShell + PanelHost | **DONE** — two-column MVP-0 layout |
| P2-02 LayersPanel + ThumbnailService | **DONE** — 2D placeholders, mirror tree |
| P2-03 OptionsBar | **DONE** — declarative tool schemas |
| P2-04 default keymap | **DONE** — no accelerator conflicts |
| P2-05 preferences | **DONE** — `@psyclone/platform` PrefsStore |
| P2-06 widgets | **DONE** — ScrubbySlider + numeric expressions |
| P2-07 layer structural ops | **DONE** — visible/name/delete/merge_down/flatten |
| P2-08 adjustment model | **DONE** — 9 kinds + CPU apply |
| P2-09 GPU kernels | pending |
| P2-10 Curves UI | pending |
| P2-11 fill layers | **DONE** — solid + gradient sample |
| P2-12/13 filters | **DONE** — framework + 4 MVP kernels |
| P2-14/15 selection tools | **DONE** — marquee/lasso/wand math + combine |
| P2-16 marching ants | **DONE** — contour + overlay ants |
| P2-17/18 select menu / quickmask | pending |
| P2-19/20 brush core + tip | **DONE** — residual spacing + falloff |
| P2-21 dynamics + flow | **DONE** — u16 flow accumulator |
| P2-27 modal framework | **DONE** — Enter/Esc/tool-switch |
| P2-31 descriptor reader | **DONE** — OSType skeleton + enum normalize |
| P2-22 pen/Ink | **DONE** |
| P2-28 resample | **DONE** |
| P2-30 snap | **DONE** |
| P2-40 coalesce rules | **DONE** |
| remaining P2 | pending |

## 3. Decisions

1. Document mirror in Zustand is structure-only (JSON-serialisable); ADR-016 test updated accordingly.
2. ThumbnailService uses 2D canvas hash placeholders until mip wire-up.
3. Layer merge_down is structural stub (name join); pixel merge needs compositor apply.

## 4. Escalations

None.