# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09` only

## Phase status
| Phase | Status |
|---|---|
| 0–3 | Structural/partial complete (see PHASE* docs) |
| 4 | **Structural pass P4-01…P4-27** — see PHASE4-PROGRESS.md |

## Next (Phase 5 or depth)
1. Grow corpus to 200 files; wire full PSD open→preserve→write round-trip in CI
2. Phase 5: 16-bit, performance, iPad
3. GPU present + WASM paint bind
4. Human: signing, ADR-025 deps

## Commands
```
cargo test -p psyclone-core --lib
pnpm exec vitest run
node tests/fidelity/roundtrip.mjs
node tools/psd-corpus/matrix.mjs
pnpm dev:desktop
```