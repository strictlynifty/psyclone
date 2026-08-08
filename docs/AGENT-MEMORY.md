# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (FG/BG · viaCut · pixel clipboard · stroke selection)
**Tip:** pending commit on `main` (after deploy)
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

### Colours (Photoshop X/D)
| Piece | Status |
|-------|--------|
| `backgroundHex` + OptionsBar BG picker | LIVE |
| Swap FG/BG (X) · Default black/white (D) | LIVE + vitest |
| Edit ▸ Fill FG (Alt+Backspace) / BG (⌘⌫) | LIVE · syncs host selection → core |

### Layer
| Piece | Status |
|-------|--------|
| Layer via Copy ⌘J (no sel → duplicate) | LIVE |
| Layer via Cut ⇧⌘J (copy + clear source) | LIVE |
| Duplicate Layer menu-only (accel owned by viaCopy) | LIVE |

### Edit clipboard (host module — Rule 2)
| Piece | Status |
|-------|--------|
| Copy / Copy Merged / Cut / Paste | LIVE · `clipboard/pixelClipboard.ts` |
| Stroke Selection… (FG hollow frame) | LIVE + vitest |
| Pixels never in Zustand | asserted |

### Prior still true
View zoom · opacity · cycle blend · JPEG q · solo/show · arrange · Image Size · recovery

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens · #6 full 3-OS glyph proof · #9 packaged GUI taskkill

## Tests
pixelClipboard (6) + sessionStore FG/BG (2) + prior green
