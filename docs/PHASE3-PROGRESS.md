# Phase 3 progress — agent handoff

**Last updated:** 2026-08-08
**Also read:** `docs/AGENT-MEMORY.md` · `docs/PHASE3-EXIT.md`

## Resume

```
Levels/Curves/Brightness-Contrast/Exposure dialogs + core LUT kernels;
filter param dialogs; Patterns; type host face. Exit complete: NO.
```

## Latest wave (large)

| Area | Detail |
|------|--------|
| **P3-19** | Levels, Curves (CurveEditor), BC, Exposure dialogs → ApplyPaintFilter extra_json |
| **Core** | KernelId BrightnessContrast/Levels/Curves/Exposure via build_lut |
| **P3-20** | Param dialogs (prior) · Filter Gallery |
| **P3-30** | Patterns panel (prior) |
| Deploy | https://ps.strictlynifty.xyz |

## External blockers (honest)

1. PSYCLONE_STYLE_GOLDENS — never self-bless
2. Packaged Electron taskkill — packagedGuiKill OPEN
3. Glyph render proof on macOS/Linux
