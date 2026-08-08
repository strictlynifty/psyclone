# Phase 6 progress � exit-criteria hardening

**Last updated:** 2026-08-08  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P6-01..22 | **DONE** (CAF OUT) | See prior depth pass |
| **Exit: Actions fidelity** | **DONE (structural)** | 30-step + resize/comps/profile play identical; **pixel** paint/filter/liquify/gallery remain param-accepted no-ops on DocTree (pixels: PaintWorkspace) |
| P6-02 play depth | **Stronger** | Actions UI + wasm play + F32 paint host + GPU clear/blit IR |
| P6-10 HDR / A2 | **Stronger** | F32 host + linear flatten + 32-bit preview + HDR Toning filter |
| P6-14 Layer Comps | **Stronger** | UI + **1065+cmls write** + **1065+cmls decode on open** (seed panel with visibility maps); Adobe field-for-field progressive |
| P6-13 Indexed/Bitmap | **Stronger** | FS dither core + **palette editor dialog** (adaptive/gray/custom, nearest/FS) + Bitmap threshold/Bayer; still destructive quantize not full mode |
| P6-15 Artboards | **Stronger** | Core membership + **open seed/clear/reparent** dual-write + arena groups for ULID members + export nest; Adobe progressive |
| P6-20 / P6-22 | **Stronger** | Tool/shell a11y + **full Electron menu** via `t()` |
| P6-11 Formats TGA/ICO/HDR | **Stronger** | TGA + ICO + BMP + **HDR R/W** + host export; EXR/AVIF/APNG still ADR-025 |
| P6-12 SVG | **Stronger** | Path geometry R/W (no resvg); host open→shape layers + export; core parser expanded |
| P6-20 Localisation | **Stronger** | Typed catalogs + prefs language switcher; stub es/fr/de/ja; Artboards panel uses `t()` |
| P6-16 Liquify | **DONE (UI+host mesh)** | Filter menu + AppShell modal + host WarpMesh commit; core `filters/liquify.rs` still source of truth for mesh math |
| P6-17 Blur Gallery | **DONE (exact kernels)** | Filter menu + dialog; kinds ? field/iris/tilt/path/spin paint filters ? `blur_gallery` |
| P6-19 Soft proof | **DONE (UI+present)** | View menu Proof Colors / Gamut Warning / Paper White; proofSession + present post-process; Chromium ICC honesty (R4) |
| **Exit: CLI 200** | **DONE** | `REQUIRE_CLI_200=1` processes 200 synthetic PSDs, 0 crashes |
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
