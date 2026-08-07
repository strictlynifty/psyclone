# Phase 6 progress — Ecosystem

**Last updated:** 2026-08-07

| ID | Status | Notes |
|---|---|---|
| P6-01 recordability | **DONE** | `history/record.rs` seed registry + audit + report |
| P6-02 Actions panel | **DONE** | `panels/actions/ActionsPanel.tsx` |
| P6-03 Batch | **DONE** | `dialogs/Batch.tsx` |
| P6-04 Image Processor | **DONE** | `dialogs/ImageProcessor.tsx` |
| P6-05 Script API types | **DONE** | `packages/scripting` + `psyclone.d.ts` |
| P6-06 Sandbox | **DONE** | capability deny + hostile checks |
| P6-07 CLI | **DONE** | `apps/cli/src/main.mjs` headless scaffold |
| P6-08 Variables | **SCAFFOLD** | deferred UI dialog |
| P6-09 Registries | **DONE** | closed external registration |
| P6-10 F32 linear | **DONE** | `tiles/f32.rs` |
| P6-11 BMP/TGA | **DONE** | `codec/extra.rs` |
| P6-12 SVG paths | **DONE** | M/L/Z parser (no resvg dep) |
| P6-13 Indexed/Bitmap | **DONE** | `color/indexed.rs` |
| P6-14 Layer comps | **DONE** | pairing 1065+cmls helper |
| P6-15 Artboards | **DONE** | top-level-only model |
| P6-16..18 Liquify/Blur/Gallery | **SCAFFOLD** | dirs only |
| P6-19 Soft proof | **DONE** | honest display caveat |
| P6-20 i18n | **DONE** | minimal catalog |
| P6-21 CAF | **OUT** | gate §6.6 not yes |
| P6-22 A11y | **SCAFFOLD** | residual |

## Verification
cargo test -p psyclone-core --lib  # 322+
cargo clippy -p psyclone-core --all-targets -- -D warnings
node apps/cli/src/main.mjs --script x.ts --out target/cli-out
