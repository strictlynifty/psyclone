# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (kill e2e tool · planRecovery · font host win · smart-filter depth · style cargo driver)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## Shipped (this batch + prior cargo-free)

### Exit #9 crash recovery
| Piece | Status |
|-------|--------|
| `planRecovery()` structured restore plan | LIVE in crashJournal |
| File ▸ Recover uses planRecovery | LIVE |
| `writeMidStrokeKillScenario` (desktop recovery.ts) | LIVE |
| `tools/electron-kill-e2e/run.mjs` | **pass** FS mid-stroke kill |
| Packaged GUI taskkill | still operator / open |

### Exit #6 font tofu (Windows host)
| Piece | Status |
|-------|--------|
| `tools/font-tofu-host/run.mjs` | scans Fonts dir; **emoji+CJK+latin present on this PC** |
| 3-OS proof | still open (macOS/Linux not here) |

### Exit #2 smart filters
| Piece | Status |
|-------|--------|
| setSmartFilterParam / clearLast / clearStack | LIVE |
| 12-stack reopen+toggle+shared mask tests | stronger |

### Exit #1 style
| Piece | Status |
|-------|--------|
| style-fidelity run.mjs invokes cargo determinism | pass |
| PSYCLONE_STYLE_GOLDENS | still empty (no PS files) |

### Exit #3 / #11 (prior)
| ROI 60L release p50 | **15.96 ms PASS** |
| style_stack baselines | **recorded** Ryzen 5 1600 |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 external PS goldens ±2/255
- #6 full 3-OS face proof (Windows host face *presence* only)
- #9 packaged process kill (FS e2e done)
- #5 EngineData composites

## Next
1. PS style goldens when operator provides path
2. Packaged Electron taskkill once package runs
3. macOS/Linux font host probes
4. Phase 4 after remaining honesty

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
node tools/electron-kill-e2e/run.mjs
node tools/font-tofu-host/run.mjs
node tools/style-fidelity/run.mjs
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```
