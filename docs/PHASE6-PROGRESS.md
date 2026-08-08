# Phase 6 progress ï¿½ exit-criteria hardening

**Last updated:** 2026-08-08  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P6-01..22 | **DONE** (CAF OUT) | See prior depth pass |
| **Exit: Actions fidelity** | **DONE (structural)** | 30-step + resize/comps/profile play identical; **pixel** paint/filter/liquify/gallery remain param-accepted no-ops on DocTree (pixels: PaintWorkspace) |
| P6-02 play depth | **Stronger** | paint dual-write blend/vis/mask; **session mirror (blend+delete+merge+dup) + present after corePlayAction**; ensureArtboard host residual |
| P6-10 HDR / A2 | **Stronger** | F32 host + linear flatten + 32-bit preview + HDR Toning filter |
| P6-14 Layer Comps | **Stronger** | UI + 1065+cmls R/W + open seed; **V/P/A capture flags** (fixed bit0 never forced); Adobe progressive |
| P6-08 Variables | **Stronger** | Dialog wired (Automate â–¸ Variables); bindings â†’ name/vis/typeText; Export Layers link |
| P6-07 CLI 500 | **Stronger** | `REQUIRE_CLI_500` green (cycle-expand + PNG stubs); pad target 500 |
| P6-03 Batch | **Stronger** | Dialog + menu; multi-file picker plan; `{action}` destPath; play named action on active doc; action datalist; CLI FS |
| P6-04 Image Processor | **Stronger** | Dialog + **native menu** Automate; JPEG quality plan |
| P6-09 Plugin seams | **Stronger** | Built-in inventories expanded (formats/tools/panels/filters); external still closed |
| P6-05/06 Scripting | **Stronger** | UI bridge shared with Actions play; filter/resize real core ops; Play Current Action |
| P6-02 Actions UI | **Stronger** | New/import/export JSON; comps/artboard/export panel+menu record hooks; select current; clear/delete |
| P6-01 Recordability | **Stronger** | + **setLayerFillOpacity/Clipping/MaskParams + **reorderLayer** + **flatten/lock/translate + **setLayerColorLabel + setSmartPlacement + **newLayer** record/play; mirror per-step state; artboard/export/duplicate; paint dual-write; opacity scrub; galleryFilter; membership; play suspends record |
| P6-19 Soft proof menu | **Stronger** | Native View â–¸ Proof Colors / Gamut / Paper White / Display Profile |
| P6-13 Indexed/Bitmap | **Stronger** | FS dither core + **palette editor dialog** (adaptive/gray/custom, nearest/FS) + Bitmap threshold/Bayer; still destructive quantize not full mode |
| P6-15 Artboards | **Stronger** | Core membership + **open seed/clear/reparent** dual-write + arena groups for ULID members + export nest; Adobe progressive |
| P6-20 / P6-22 | **Stronger** | Tool/shell a11y + deep Electron menus + **command palette** (`02` Ctrl/âŒ˜+P) |
| P6-11 Formats TGA/ICO/HDR | **Stronger** | TGA + ICO (BITMAP + **PNG-in-ICO host async**) + BMP + HDR R/W; EXR/AVIF/APNG ADR-025 |
| P6-12 SVG | **Stronger** | Path geometry R/W (no resvg); host openâ†’shape layers + export; core parser expanded |
| P6-20 Localisation | **Stronger** | shell/toolbar/OptionsBar/Layers/Adjust titles/Navigator; es tool+tabs stubs; Character/Paths/SF; partial es/fr/de/ja |
| P6-16 Liquify | **DONE (UI+host mesh)** | Filter menu + AppShell modal + host WarpMesh commit; core `filters/liquify.rs` still source of truth for mesh math |
| P6-17 Blur Gallery | **DONE (exact kernels)** | Filter menu + dialog; kinds ? field/iris/tilt/path/spin paint filters ? `blur_gallery` |
| P6-19 Soft proof | **DONE (UI+present)** | View menu Proof Colors / Gamut Warning / Paper White; proofSession + present post-process; Chromium ICC honesty (R4) |
| **Exit: CLI 200** | **DONE** | `REQUIRE_CLI_200=1` processes 200 synthetic PSDs, 0 crashes |
| **Exit: CLI 500** | **DONE (structural)** | `REQUIRE_CLI_500=1` 500 opens + stub PNG exports, 0 crashes; text replace is tag probe not full EngineData |
| **Exit: Sandbox** | **DONE** | CLI + script host smoke |
| **Exit: Recordability CI** | **DONE** | report.mjs + rust seed_audits_clean |
| **Exit: Format matrix** | **DONE** | generated md |
| **Exit: Batch bound retain** | **DONE** | batchRunner O(1) retain smoke |
| **Exit: 32-bit linear** | **DONE** | A2 unit test |
| P6-10 32-bit / A2 | **Stronger** | F32 paint host + linear flatten + 32-bit preview exposure |

## Verification
```
cargo test -p psyclone-core --lib   # 340+
cargo clippy -p psyclone-core --all-targets -- -D warnings
REQUIRE_CLI_200=1 node apps/cli/src/main.mjs --script x.ts --input corpus/synthetic --out target/cli-out --max-files 200
node packages/scripting/scripts/smoke.mjs
node tests/cli/batch-smoke.mjs
node tools/recordability/report.mjs
```
