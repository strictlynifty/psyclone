# Phase 2 progress — agent handoff

> **Resume first:** this file + `CLAUDE.md` + `docs/_SPINE.md` + `docs/PHASE1-PROGRESS.md`.  
> Task IDs only from `09` §4. Do not invent IDs.

**Last updated:** 2026-08-07  
**Remote:** https://github.com/strictlynifty/psyclone.git · `main`  
**Tip (at write time):** see `git log -1` · **also read `docs/AGENT-MEMORY.md`**

---

## 1. Copy-paste resume prompt

```
Read CLAUDE.md, docs/_SPINE.md, docs/AGENT-MEMORY.md, docs/PHASE1-PROGRESS.md, docs/PHASE2-PROGRESS.md.
Phase 1: P1-01…P1-39 done (skeleton-or-better); P1-29/32 open→tiles deepened.
Phase 2: structural IDs done; P2-07/24 paint host; P2-33 export+import .psy UI;
  DocTree apply on wasm (Add/Remove/SetVisible+paint visibility); WorkspaceInfo;
  P2-09 CPU Invert on flatten (GPU WGSL still unwired); P2-36 MemoryBroker tests.
NEXT incomplete: WebGPU lut.wgsl colour attach (composite IR); FlattenRgba→GPU upload;
  P2-39 signing (secrets). Phase 3: deepen styles/filters/type (rustybuzz blocked).
Gates: cargo test -p psyclone-core --lib paint::; pnpm --filter @psyclone/ui test;
  vitest --project desktop-services; pnpm test:shell;
  after UI: web build + node tools/web-deploy.mjs
Continue deepening in 09 §4 order without inventing IDs.
```

## 2. Status matrix (P2)

| ID | Status | Notes |
|---|---|---|
| P2-01 | **DONE** | Two-column AppShell + PanelHost |
| P2-02 | **DONE** | LayersPanel + 2D ThumbnailService |
| P2-03 | **DONE** | OptionsBar schemas |
| P2-04 | **DONE** | default keymap, no conflicts |
| P2-05 | **DONE** | @psyclone/platform PrefsStore |
| P2-06 | **DONE** | ScrubbySlider, numeric expr |
| P2-07 | **DONE** (deepened) | layer ops + Ensure/Remove paint; SetLayerVisible → paint flatten skip |
| P2-08 | **DONE** | AdjustmentParams + CPU apply |
| P2-09 | **DONE** (CPU + WebGL2 pass) | RgbLut + SetDisplayLut/Invert; lutPack; **WebGL2 fullscreen lutPass** (C7); WebGPU still bind+stats until composite IR colour target |
| P2-10 | **DONE** | CurveEditor + pointsToLut |
| P2-11 | **DONE** | Solid/Gradient fill |
| P2-12/13 | **DONE** | filter framework + 4 kernels |
| P2-14/15 | **DONE** (shell deepened) | marquee drag + Delete clear; lasso/combine still core-only |
| P2-16 | **DONE** | contour + ants overlay |
| P2-17 | **DONE** | registerSelectCommands |
| P2-18 | **DONE** | QuickMask model |
| P2-19/20/21 | **DONE** | spacing residual, tip, flow u16 |
| P2-22 | **DONE** | Ink health + coalesced samples |
| P2-23 | **DONE** | StrokeSmoother leash |
| P2-24 | **DONE** (deepened) | stroke + New/Open/+Layer → core tiles; chunked loads; FlattenRgba present |
| P2-25 | **DONE** | gradient tool math + GradientEditor |
| P2-26 | **DONE** | ColorPicker + eyedropper options |
| P2-27 | **DONE** | ModalSession + Free Transform handles |
| P2-28 | **DONE** | Nearest/Bilinear/Bicubic + rotate90 |
| P2-29 | **DONE** | clampCrop |
| P2-30 | **DONE** | snap_point priority |
| P2-31 | **DONE** | descriptor OSType reader |
| P2-32 | **DONE** | writePsdTier2 raw channels + round-trip test |
| P2-33 | **DONE** (deepened) | package/import .psy + Export/Open .psy UI; mirror uses core ULIDs |
| P2-34 | **DONE** | IccProfile store (no lcms2 yet) |
| P2-35 | **DONE** | registerFileCommands |
| P2-36 | **DONE** (deepened) | DocumentViewManager + N WebContentsViews + MemoryBroker grants; shell-renderer chrome split still future |
| P2-37 | **DONE** | dpr.ts backing store |
| P2-38 | **DONE** | CancelToken + Progress |
| P2-39 | **scaffold** | tools/release README; **deferred to public release** (unsigned OK for full desktop dev; paid certs not a plan change) |
| P2-40 | **DONE** | may_coalesce + windows |
| P2-41 | **DONE** | MetaBag |
| P2-42 | **DONE** | preserve_unknown key order |

## 3. Decisions / constraints carried forward

1. React never holds pixels (ADR-016). Document mirror is JSON-serialisable structure only.
2. ThumbnailService is 2D canvas only — never a second GPU context.
3. PSD write uses **raw** compression in Phase 2; RLE default is Phase 3 production path.
4. Content hash for `.psy` is FNV-1a placeholder until BLAKE3 admitted (ADR-025).
5. ADR-013 default tile size **128 Accepted** (P1-35).
6. Oracle independence: core never depends on testkit.

## 4. Escalations needing a human

| Item | Why |
|---|---|
| P2-39 code signing / notarisation | Requires certificate secrets not in repo |
| zune-jpeg | Not in workspace deps (ADR-025) |
| lcms2 wasm | ADR-020 provisional spike |
| Pinned multi-OS GPU ΔE | Needs reference hardware |

## 5. After Phase 2

Start Phase 3 at **P3-01** layer styles per `09` §4 Phase 3 table. Do not invent IDs.