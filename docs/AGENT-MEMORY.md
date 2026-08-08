# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-18 type convert · P3-24 channel split · style fingerprint · KEY_OSTYPE growth)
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

### P3-18 Type convert / anti-alias
| Piece | Status |
|-------|--------|
| Type ▸ Convert to Shape | LIVE (mirror shapeMeta fromType) |
| Type ▸ Convert to Work Path | LIVE (coreSetWorkPathRect bounds) |
| applyAntiAliasRgba kernel | LIVE + tests |
| Character anti-alias select testid | LIVE |

### P3-24 Channels split/merge structure
| Piece | Status |
|-------|--------|
| channelOps planSplit/planMerge | LIVE |
| Channels panel Split/Merge buttons | LIVE (structure plans) |

### Exit #1 style self-oracle
| Piece | Status |
|-------|--------|
| style_suite_fingerprint FNV-1a | stable self-regression (NOT PS golden) |

### P3-27 descriptor table
| Piece | Status |
|-------|--------|
| KEY_OSTYPE growth for P3-29 adj keys | LIVE |

### Prior
Exit #3 15.96ms · #11 baselines · #9 FS kill · #6 Win fonts · P3-29 modelled write · Global Light

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS ±2/255 goldens
- #6 3-OS glyph proof  
- #9 packaged GUI kill

## Tests
core: 428 · ui+psd-ts+desktop: 305

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```
