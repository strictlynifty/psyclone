# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-31 rasterize plans · Custom filter · Paragraph depth · preserve ordinal)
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

### P3-31 Rasterize
| Piece | Status |
|-------|--------|
| `rasterizePlan` Photopea-style warnings | LIVE |
| Rasterize Layer/Type/Shape/Fill/Mask commands | use plan |
| Rasterize Fill Content / Layer Mask menus | LIVE |

### P3-20 Custom filter
| Piece | Status |
|-------|--------|
| KernelId::Custom 3×3 convolve | LIVE |
| Filter ▸ Custom identity menu | LIVE |
| identity kernel unit test | green |

### P3-18 Paragraph
| Piece | Status |
|-------|--------|
| space before/after + hyphenate UI | LIVE + test |

### Preserve ordinal
| Piece | Status |
|-------|--------|
| opaque keys re-emit sorted by ordinal | test green |

### Prior still true
Exit #3 15.96ms · #11 baselines · #9 FS kill · type convert · channel split · P3-29 modelled write

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens ±2/255
- #6 3-OS glyph proof
- #9 packaged GUI kill

## Tests
core: 429 · ui+psd-ts+desktop: 314

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```
