# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (soft type-mask A8 · Fade custom · pattern list/delete)
**Tip:** `8433406` � branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm` → web build → `node tools/web-deploy.mjs`

---

## This batch

### P3-18 soft Type Mask (A8) + vertical
| Piece | Status |
|-------|--------|
| `applySoftTypeMaskFromRaster` temp layer + SelectLayerTransparency | LIVE + vitest mock |
| Type tool + Type on Path use soft A8 (AABB fallback) | LIVE |
| Rust: select_layer_transparency soft edge + survives remove_layer | green |
| Vertical Type (options + Type ▸ Vertical Type) | LIVE |
| Filter ▸ Offset | LIVE |

### P3-18 type on path (prior + still true)
| Piece | Status |
|-------|--------|
| raster stamp · path · Character AA · Type Mask soft | LIVE |

### Edit Fade + patterns
| Piece | Status |
|-------|--------|
| Fade 25/50/75 + **Fade Amount…** (prompt, parseFadeAmount) | LIVE |
| List Patterns / Delete Last Pattern | LIVE |
| Pattern Overlay host bitmap + picker | LIVE |

### Prior still true
Define/Fill pattern · multi-island path · channel plane · style-emit · vmsk · exit #3/#11

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packaged kill

## Tests
core: **457** · typeMaskSelect + fadeAmount + typeOnPath vitest green
