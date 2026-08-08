# Phase 3 progress — agent handoff

**Last updated:** 2026-08-07
**Also read:** `docs/AGENT-MEMORY.md` · `docs/PHASE3-EXIT.md`

## Resume

```
Soft Type Mask A8 (temp layer + SelectLayerTransparency).
Fade Amount… prompt; List/Delete patterns. Exit product-complete: NO.
```

## Latest wave

| Area | Detail |
|------|--------|
| **P3-18 soft mask** | `typeMaskSelect.applySoftTypeMaskFromRaster` — Type tool + Type on Path; AABB fallback |
| **Edit Fade** | Fade Amount… + parseFadeAmount; List/Delete Last Pattern menus |
| Tests | core **457**; typeMaskSelect + fadeAmount vitest |

## Prior wave (still true)

Type-on-path stamp · Pattern Overlay bitmap · Fade 25/50/75 · deploy ps.strictlynifty.xyz

## External blockers (honest)

1. PSYCLONE_STYLE_GOLDENS — never self-bless
2. Packaged Electron taskkill
3. Glyph render proof on macOS/Linux hosts
