# Style fidelity goldens — exit #1 (Photoshop-sourced only)

**Do not self-bless.** Spine trap: never write goldens from Psyclone output.

## Layout

Point `PSYCLONE_STYLE_GOLDENS` at a directory containing:

| File | Source |
|------|--------|
| `case-00.rgba` … `case-39.rgba` | Raw straight RGBA8 from Photoshop (width×height×4) |
| `case-00.out.rgba` … | Optional: Psyclone render for comparison (max \|Δ\| ≤ 2) |
| `manifest.json` | Optional: `{ "width": N, "height": N, "cases": 40 }` |

## Run

```bash
# Determinism always (no goldens required):
cargo test -p psyclone-core --lib style::fidelity

# Emit Psyclone candidates (case-NN.out.rgba only — never goldens):
cargo run -p psyclone-bench --bin style-emit-candidates --release -- tests/golden/style-fidelity/candidates 64
# or:
node tools/style-fidelity/emit-candidates.mjs

# With external goldens (place case-NN.rgba next to case-NN.out.rgba):
set PSYCLONE_STYLE_GOLDENS=D:\goldens\style40
node tools/style-fidelity/run.mjs
```

## Status

Until `PSYCLONE_STYLE_GOLDENS` is populated from Photoshop on a ref machine, exit #1 remains **partial** (self-regression fingerprint + candidate emit only).
