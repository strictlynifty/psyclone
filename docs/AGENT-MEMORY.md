# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (human-required.md · registry expand)
**Tip:** *(pin after commit)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  
**Human blockers:** [`docs/human-required.md`](human-required.md) — goldens, 3-OS glyphs, packaged kill, B.1 laptop, ADR-025, PS open, iPad

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off). Large batches preferred.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm[:fast]` → `@psyclone/web` build → `node tools/web-deploy.mjs`
pnpm path: `%LOCALAPPDATA%\pnpm\.tools\pnpm\10.28.0\bin\pnpm.CMD`

---

## This batch

| Piece | Status |
|-------|--------|
| **`docs/human-required.md`** | Human-only gates A–H (goldens, 3-OS, kill, B.1, ADR-025, PS, iPad) |
| **P6-09 registry** | Built-ins expanded (svg/tga/ico/…); About status inventory |
| Prior | Comps V/P/A · Variables · CLI 500 · Batch/IP · SVG · artboards |

## Tests

compsSession **6** · variables **3** · CLI 500 green

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Formats · SVG · artboards · Variables · CLI 500 structural; CAF OUT | EXR/AVIF/APNG/core JPEG ADR-025 |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Blocked

1. EXR/AVIF/APNG/core JPEG — ADR-025
2. B.1 formal laptop
3. Phase 3 #1/#6/#9 external
4. iPad packaging
5. CLI “replace named text layer” full EngineData edit — structural probe only
6. SVG arcs / resvg — ADR-025

## Decisions

- CLI 500 may **cycle-expand** a 200-file corpus rather than force disk 500 before gen runs (still honest: 500 open ops).
- Comps V bit is never coerced true on seed.
- Variables apply only mirror chrome (name/vis/typeMeta); pixels stay on paint host.
