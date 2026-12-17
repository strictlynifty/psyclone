# Style fidelity goldens — exit #1 (Photoshop-sourced only)

**Do not self-bless.** Spine trap: never write goldens from Psyclone output.

## Layout

Point `PSYCLONE_STYLE_GOLDENS` at a directory containing:

| File                            | Source                                                   |
| ------------------------------- | -------------------------------------------------------- |
| `case-00.rgba` … `case-39.rgba` | Raw straight RGBA8 from Photoshop (width×height×4)       |
| `case-00.out.rgba` …            | Optional: Psyclone render for comparison (max \|Δ\| ≤ 2) |
| `manifest.json`                 | Optional: `{ "width": N, "height": N, "cases": 40 }`     |

## Run

```bash
# Determinism always (no goldens required):
cargo test -p psyclone-core --lib style::fidelity

# Emit Psyclone candidates (case-NN.out.rgba only — never goldens):
cargo run -p psyclone-bench --bin style-emit-candidates --release -- tests/golden/style-fidelity/candidates 64
# or:
node tools/style-fidelity/emit-candidates.mjs

# Checksum manifest for human handoff (candidates only):
node tools/style-fidelity/manifest-candidates.mjs
# → tests/golden/style-fidelity/candidates/candidates.manifest.json

# With external goldens (place case-NN.rgba next to case-NN.out.rgba):
set PSYCLONE_STYLE_GOLDENS=D:\goldens\style40
node tools/style-fidelity/run.mjs
```

## Operator handoff (Photoshop goldens)

1. Emit candidates (above) and run `manifest-candidates.mjs` — record `fnv1a32` hashes.
2. On a machine with Photoshop, render each case to raw RGBA8 `case-NN.rgba` (same size as candidates; default 64×64).
3. Set `PSYCLONE_STYLE_GOLDENS` to that directory (candidates can live there too as `*.out.rgba`).
4. `node tools/style-fidelity/run.mjs` → exit #1 **measured-pass** only if max |Δ| ≤ 2.

**Never** rename `case-NN.out.rgba` → `case-NN.rgba`. That self-blesses and is a Spine trap.

## Status

Until `PSYCLONE_STYLE_GOLDENS` is populated from Photoshop on a ref machine, exit #1 remains **partial** (self-regression fingerprint + candidate emit only).
