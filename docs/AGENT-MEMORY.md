# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (cargo free · style_stack baselines · 60L interactive measured)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs / large phase chunks. **Cargo host tests free** (SAC Off after reboot).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This session shipped (cargo free batch)

### Exit #11 style_stack baselines RECORDED
| Case | p50 | p95 |
|------|-----|-----|
| ten_effects_256 | 138.95 ms | 141.13 ms |
| 20L×ten_effects_128 | 693.28 ms | 695.36 ms |
| forty_case_64 | 20.95 ms | 20.98 ms |
| Machine | AMD Ryzen 5 1600 · 15.9 GB · Win 10.0.26200 |

### Exit #3 interactive 60L MEASURED (release)
| Metric | Value |
|--------|-------|
| ROI 256² after opacity change p50 | **15.96 ms** |
| p95 | 16.34 ms |
| Full 2048² | 2136 ms (not claimed interactive) |
| Gate | p50 < 100 ms **PASS** |
| Test | `interactive_60_layer_20_adj_roi_under_100ms` (--release) |
| Report | `tools/interactive-budget/measured.json` |

### Rust verification
| Suite | Result |
|-------|--------|
| psyclone-protocol --lib | 53 pass |
| psyclone-core --lib | **425 pass** |
| style::fidelity | 3 pass |
| path random_boolean | pass |

## Exit honesty
Product-complete Phase 3: **NO** (still need #1 PS goldens, #6 3-OS tofu, #9 packaged kill, #5 EngineData composites)
- #3 paint-host release **PASS** (wasm UI path not separately timed)
- #11 baselines **RECORDED**

## Next
1. External PS style goldens (PSYCLONE_STYLE_GOLDENS)
2. Packaged Electron force-kill e2e
3. 3-OS font tofu when hosts available
4. Phase 4 after remaining honesty

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
cargo test -p psyclone-core --release --lib interactive_60_layer_20_adj_roi_under_100ms -- --nocapture
cargo bench -p psyclone-bench --bench style_stack -- --sample-size 20
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```
