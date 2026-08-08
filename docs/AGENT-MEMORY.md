# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-29 modelled write depth · per-effect vis · snapshot multi-pin · prior Global Light)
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

## This batch

### P3-29 modelled PSD write
| Piece | Status |
|-------|--------|
| channelMixer / photoFilter / gradientMap / selectiveColor / equalize | LIVE descriptors |
| GdFl gradient fill tagged | LIVE |
| Multi-layer fill+grad+shape+adj write → ingest | test green |

### P3-07 per-effect visibility
| Piece | Status |
|-------|--------|
| Layer Style dialog checkboxes per tab | LIVE |
| SetEffectVisibility command emit | LIVE |
| OK respects tab visibility | LIVE |

### P3-26 snapshots
| Piece | Status |
|-------|--------|
| multi-pin / re-pin cargo test | green |
| paintSnapshots 12-cap + vitest | green |

### Prior still true
Exit #3 ROI 15.96ms · #11 baselines · #9 FS kill · #6 Win fonts · Global Light · EngineData cat7

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens ±2/255
- #6 3-OS glyph proof
- #9 packaged GUI kill

## Tests
core: 427 · ui+psd-ts+desktop: 297

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
node tools/electron-kill-e2e/run.mjs
```
