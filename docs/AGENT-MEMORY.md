# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09`; README + CLAUDE.md

## Phase status
| Phase | Status |
|---|---|
| 0–6 | **Structural + depth** for all in-scope IDs; P6 exit criteria closed where automatable |

## Residual (human / hardware)
- Reference B.5; iPad soak; App Store; code signing
- Photoshop human gate; ADR-025 full codecs
- P6-21 CAF OUT until §6.6; Phase 7 G5 default no

## Commands
```
cargo test -p psyclone-core --lib
REQUIRE_CLI_200=1 node apps/cli/src/main.mjs --script x.ts --input corpus/synthetic --out target/cli-out --max-files 200
node packages/scripting/scripts/smoke.mjs
pnpm dev:desktop
```
