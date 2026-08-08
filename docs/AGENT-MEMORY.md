# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-19 .cube LUT · P3-25 workspace options · P3-28 vmsk bounds)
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

## This batch (2026-08-07)

### P3-19 Color Lookup `.cube`
| Piece | Status |
|-------|--------|
| `filters/cube.rs` parse + trilinear apply | LIVE |
| `ApplyPaintFilter.extra_json` optional wire field | LIVE (codegen) |
| Image ▸ Color Lookup from .cube… file picker | LIVE |
| Built-in warm/cool/teal still default menu | LIVE |
| unit: cube parse + identity mid-gray | green |

### P3-25 Workspace capture options
| Piece | Status |
|-------|--------|
| `includeFloating` / `includePanelSizes` on capture | LIVE |
| delete/rename/list newest workspaces | LIVE |
| Window ▸ Workspace menus (docked-only, apply last, delete last) | LIVE |

### P3-28 vector depth
| Piece | Status |
|-------|--------|
| `vmskAxisBounds` for knot ROI | LIVE |
| tier3 `vstk`/`vscg`/`vogk` descriptor parse | LIVE |

### Prior still true
P3-13 stroke · P3-14 path→mask · Auto*/SH/Replace/Selective · Smart Sharpen · vmsk write
Exit #3 15.96ms · #11 baselines · #9 FS kill

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens ±2/255
- #6 3-OS glyph proof
- #9 packaged GUI kill

## Tests
core: **~445+** · ui suite expanded (cube + dock options)

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```

## Still open
1. `PSYCLONE_STYLE_GOLDENS` for exit #1
2. macOS/Linux font tofu
3. Packaged Electron taskkill e2e
4. True vector-mask render (still selection→user mask stand-in)
5. Full EngineData grammar (Phase 4)
