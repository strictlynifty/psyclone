# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09` only

## Phase status
| Phase | Status |
|---|---|
| 0–3 | Structural/partial complete (see PHASE* docs) |
| 4 | **P4-01…P4-27 depth pass** — 200-file corpus + EngineData/matting/blend depth; see PHASE4-PROGRESS.md |

## Next
1. Phase 5: Part B perf, 16-bit, iPad (after G3 honesty on PS human gate)
2. GPU present + WASM paint bind residual
3. Human: signing (P2-39), ADR-025 deps, Photoshop licence for true composite ΔE
4. Grow private corpus hashes when PS-authored files available

## Commands
```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/psd-corpus/gen_synthetic.mjs
REQUIRE_CORPUS_200=1 node tests/fidelity/roundtrip.mjs
REQUIRE_CORPUS_200=1 node tests/fidelity/composite.mjs
node tools/psd-corpus/matrix.mjs
pnpm dev:desktop
```
