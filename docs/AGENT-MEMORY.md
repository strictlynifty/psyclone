# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-13 stroke · P3-14 vector mask · P3-19 auto/SH/replace · P3-20 smart sharpen · vmsk)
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

## This batch (2026-08-07 late)

### P3-13 Shape stroke options
| Piece | Status |
|-------|--------|
| Cap / Join / Align / dash array in `shapeRaster` | LIVE |
| OptionsBar Cap/Join/Align (React state) | LIVE |
| `MirrorShapeMeta` stroke fields + re-edit restore | LIVE |
| unit: `shapeStrokeOptions.test.ts` | green |

### P3-14 Vector mask from work path
| Piece | Status |
|-------|--------|
| `planWorkPathAsVectorMask` | LIVE |
| Layer ▸ Vector Mask ▸ Work Path as Layer Mask | LIVE |
| Paths panel **Path → Mask** + Exclude boolean | LIVE |

### P3-28 vmsk codec (partial)
| Piece | Status |
|-------|--------|
| `encodeVmskRect` / `decodeVmskRect` / record count | LIVE in `@psyclone/psd-ts` |
| Shape modelled write emits `vmsk` from layer bounds | LIVE |
| unit: `vmsk.test.ts` encode+round-trip | green |

### P3-19 adjustments
| Piece | Status |
|-------|--------|
| Auto Tone / Contrast / Color kernels + Image menu | LIVE |
| Shadows/Highlights + Replace Color kernels + menus | LIVE |
| Color Lookup (built-in warm/cool/teal/identity) | LIVE |
| Selective Color (relative CMYK stand-in) | LIVE |
| adversarial unit tests (stretch / WB / lift / swap / LUT) | green |

### P3-20 filters
| Piece | Status |
|-------|--------|
| Custom 3×3 (prior) | LIVE |
| Smart Sharpen (thresholded unsharp) + Filter menu | LIVE |

### Prior still true
Exit #3 15.96ms · #11 baselines · #9 FS kill · type convert · channel split · P3-29 modelled write · P3-31 rasterize plans
Tip shipped: **28adb1c** (+ follow-up commit this session for LUT/selective)

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens ±2/255
- #6 3-OS glyph proof
- #9 packaged GUI kill

## Tests
core: **438** · ui+psd-ts+desktop: **319**

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib
npx pnpm@10 exec vitest run --project ui --project psd-ts --project desktop-services
```

## Still open (do not mint Phase 4 for these)
1. `PSYCLONE_STYLE_GOLDENS` for exit #1
2. macOS/Linux font tofu host
3. Packaged Electron taskkill e2e
4. Full EngineData grammar (Phase 4)
5. Colour Lookup table adj (P3-19 remainder)
6. True vector-mask render (current is selection→user mask stand-in)
