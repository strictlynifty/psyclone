# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09`; README + CLAUDE.md

## Phase status
| Phase | Status |
|---|---|
| 0–4 | Complete structural (+ P4 200 corpus) |
| 5 | Structural — hardware B.1 GAP |
| 6 | **Depth pass** on residual IDs — PHASE6-PROGRESS.md |

## Residual / human
- Reference B.5; iPad soak; App Store; signing; Photoshop licence
- ADR-025 codecs (jpeg/webp/avif/exr full decode)
- Actions golden 30-step replay on real docs
- P6-21 CAF stays OUT until §6.6 gate

## Commands
```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/recordability/report.mjs
node tools/psd-corpus/format-matrix.mjs
node apps/cli/src/main.mjs --script x.ts --input corpus/synthetic --out target/cli-out
pnpm dev:desktop
```
