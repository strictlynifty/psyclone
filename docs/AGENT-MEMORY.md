# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (type-on-path AA · pattern picker · redefine-last)
**Tip:** `7556f0c` � branch `main`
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

### P3-18 type on path (stamp)
| Piece | Status |
|-------|--------|
| `planTypeOnPath` / `planTypeOnPathForText` | LIVE + vitest |
| `rasterizeTypeOnPath` (canvas rotate fillText) | LIVE |
| Type ▸ Type on Path → live type layer | LIVE (addLayer + typeMeta; committed path preferred) |
| Character AA / tracking / faux / allCaps on stamp | LIVE |
| Type Mask mode → selection AABB (no layer) | LIVE |

### P3-05/P3-30 pattern overlay from host
| Piece | Status |
|-------|--------|
| `apply_pattern_overlay_rgba8` wired in style apply | LIVE |
| Flatten resolves PatternStore bitmap | LIVE + rust unit |
| Layer Style Pattern Overlay picker + DefinePaintPattern | LIVE |
| PatternStore.define moves to end (last = chosen) | LIVE |

### Edit Fade amounts
| Piece | Status |
|-------|--------|
| `fade_base` · `FadeLastOp` | LIVE |
| Edit ▸ Fade 25% / 50% (⌘⇧F) / 75% | LIVE |

### Prior still true
Define/Fill pattern · multi-island path · channel plane · style-emit · vmsk · exit #3/#11

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 3-OS glyphs · #9 packaged kill

## Tests
core: **455** · typeOnPath + patternStore vitest green
