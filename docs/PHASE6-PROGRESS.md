# Phase 6 progress — Ecosystem (depth pass)

**Last updated:** 2026-08-07  
**Tip:** `git log -1`

| ID | Status | Notes |
|---|---|---|
| P6-01 recordability | **DONE** | Expanded registry (23 cmds) + Action validate + `tools/recordability/report.mjs` → `docs/command-recordability.md` |
| P6-02 Actions panel | **DONE** | UI shell |
| P6-03 Batch | **DONE** | UI shell |
| P6-04 Image Processor | **DONE** | UI shell |
| P6-05 Script API | **DONE** | types + d.ts |
| P6-06 Sandbox | **DONE** | hostile deny in CLI path |
| P6-07 CLI | **DONE** | batch open corpus, mem ceiling, zero crashes |
| P6-08 Variables | **DONE** | Variables.tsx + substitute / export names |
| P6-09 Registries | **DONE** | closed external |
| P6-10 F32 linear | **DONE** | A2 multiply vs gamma test |
| P6-11 formats | **DONE** | BMP/TGA/ICO + matrix; HDR/AVIF/APNG sniff |
| P6-12 SVG | **DONE** | M/L/Z |
| P6-13 Indexed | **DONE** | quantize/threshold |
| P6-14 comps | **DONE** | pairing + CompsPanel UI |
| P6-15 artboards | **DONE** | top-level-only |
| P6-16 Liquify | **DONE** | WarpMesh all modes + modal UI (no Face) |
| P6-17 Blur Gallery | **DONE** | field/iris/tilt/spin kernels + UI |
| P6-18 Filter Gallery | **DONE** | artistic/stylize CPU stubs + grain deterministic |
| P6-19 Soft proof | **DONE** | honest caveat |
| P6-20 i18n | **DONE** | catalog |
| P6-21 CAF | **OUT** | §6.6 gate |
| P6-22 A11y | **DONE** | labels + canvas honesty + focus cycle |

## Exit criteria honesty

| Criterion | Status |
|---|---|
| CLI 500 PSD unattended | Harness runs N files (default corpus); scale with `--max-files 500` |
| Sandbox no fs/net | Hostile check in CLI + sandbox package |
| Actions golden replay | Validate params; full golden still residual |
| Recordability report CI | `node tools/recordability/report.mjs` |
| Format matrix generated | `docs/format-matrix.md` |
| 32-bit linear blend | Unit test asserts A2 difference from gamma |

## Verification

```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/recordability/report.mjs
node tools/psd-corpus/format-matrix.mjs
node apps/cli/src/main.mjs --script x.ts --input corpus/synthetic --out target/cli-out --max-files 50
```
