# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (path fill · gradient fill · groups · TIFF RGBA · glyph ink · Q-mask)
**Tip:** *(update after commit)* · branch `main`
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

### P3-14 path fill
| Piece | Status |
|-------|--------|
| `rasterizeFillRgba` + Paths ▸ Fill | LIVE |

### P3-29 fills + groups
| Piece | Status |
|-------|--------|
| New Gradient Fill layer (FG→dark) | LIVE + vitest |
| Layer ▸ New Group (`addGroupLayer`) | LIVE |

### P3-30 TIFF RGBA
| Piece | Status |
|-------|--------|
| `encodeTiffRgba8` + Export TIFF RGBA | LIVE + round-trip test |

### Exit #6 partial
| Piece | Status |
|-------|--------|
| `glyphInk` / Type ▸ Glyph Ink Probe | LIVE (host canvas; jsdom may blank) |

### P3-21
| Piece | Status |
|-------|--------|
| Select ▸ Quick Mask Mode (Q) | LIVE (flag + status; ruby overlay later) |

### Prior still true
Path Named→A · shape re-bake · solid fill · multi-style · recovery dialog

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 full 3-OS glyph proof · #9 packaged GUI taskkill

## Tests
gradientFill + glyphInk + profileExport TIFF RGBA + pathSession green
