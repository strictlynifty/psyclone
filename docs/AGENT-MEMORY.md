# Agent memory (durable across context compaction)

## Project
- Repo: https://github.com/strictlynifty/psyclone.git (`main`)
- Normative: `_SPINE.md`; task IDs from `09`; README + CLAUDE.md

## Host (this machine)
- **GPU:** AMD Radeon RX 6400
- **Probe:** WebGL2 hardware (D3D11 ANGLE); WebGPU not exposed in automated Chrome/Playwright
- **Reports:** `docs/adr/ADR-004-appendix.md`, `bench/report-phase5.md`, `bench/host-measurement.json`

## Phase status
| Phase | Status |
|---|---|
| 0–6 | Structural + depth; P6 exit criteria where automatable |
| 5 measure | Host GPU probe + criterion benches recorded (not formal reference host) |

## Residual
- Electron stroke path for P1/P3 budgets; WebGPU when browser exposes it
- iPad: physical device soak (user has iPad; needs Mac/Xcode or alternative workflow)
- Photoshop human gate (optional); ADR-025 codecs

## Commands
```
node tests/e2e/probe-gpu.mjs
cargo bench -p psyclone-bench --bench tile_store -- --sample-size 20
node tools/perf-report/harvest-criterion.mjs
node tools/perf-report/write-phase5-host.mjs
npx vitest run packages/gpu/test
```
