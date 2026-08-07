# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09`; README + CLAUDE.md

## Phase status
| Phase | Status |
|---|---|
| 0–4 | Complete structural (+ P4 depth 200 corpus) |
| 5 | Structural pass — hardware B.1 still GAP |
| 6 | **Structural pass P6-01…** — PHASE6-PROGRESS.md |

## Residual / human
- Reference desktop B.5 fill-in; iPad soak; App Store; signing; Photoshop licence
- ADR-025 deps (rustybuzz, lcms2, zune-jpeg)
- Liquify/Blur Gallery depth; Variables dialog; a11y pass

## Commands
```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/perf-report/phase5.mjs
REQUIRE_CORPUS_200=1 node tests/fidelity/roundtrip.mjs
node apps/cli/src/main.mjs --script x.ts --out target/cli-out
pnpm dev:desktop
```
