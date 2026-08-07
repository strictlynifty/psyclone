# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09` only; README → docs/README; CLAUDE.md contract

## Phase status
| Phase | Status |
|---|---|
| 0–3 | Structural/partial complete |
| 4 | **Complete** structural+depth (200 corpus) — PHASE4-PROGRESS.md |
| 5 | **Structural pass P5-01…P5-21** — PHASE5-PROGRESS.md (hardware measurements residual) |

## Next
1. Phase 6 ecosystem (Actions, CLI, formats) when starting new work
2. Reference-host B.5 fill-in for Phase 5 exit criteria
3. Human: signing, App Store, Photoshop licence, ADR-025 deps
4. GPU present + WASM paint bind residual

## Commands
```
cargo test -p psyclone-core --lib
cargo clippy -p psyclone-core --all-targets -- -D warnings
node tools/perf-report/phase5.mjs
REQUIRE_CORPUS_200=1 node tests/fidelity/roundtrip.mjs
pnpm dev:desktop
```
