# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07
**Also read:** `docs/AGENT-MEMORY.md` · `docs/PHASE3-EXIT.md`

## Resume

```
Soft Type Mask A8; Vertical Type; Fade Amount…; Offset filter.
Exit product-complete: NO — #1 PS goldens / #6 glyphs / #9 packaged kill.
```

## Latest wave (main tip ~`8433406`)

| Area | Detail |
|------|--------|
| **P3-18 soft mask** | `typeMaskSelect.applySoftTypeMaskFromRaster` — Type tool + Type on Path; AABB fallback |
| **P3-18 vertical** | Options bar + Type ▸ Vertical Type — character columns |
| **Edit Fade** | Fade Amount… + parseFadeAmount; List/Delete Last Pattern menus |
| **P3-20** | Filter ▸ Offset menu |
| Tests | core **457**; typeMaskSelect + fadeAmount vitest |
| Deploy | https://ps.strictlynifty.xyz |

## Prior wave (still true)

Type-on-path stamp · Pattern Overlay bitmap · Fade 25/50/75 · deploy ps.strictlynifty.xyz

## External blockers (honest)

1. PSYCLONE_STYLE_GOLDENS — never self-bless
2. Packaged Electron taskkill
3. Glyph render proof on macOS/Linux hosts
