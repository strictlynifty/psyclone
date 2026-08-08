# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (SVG path I/O · a11y i18n residual · format honesty)
**Tip:** *(pin after commit)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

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
| **P6-12 SVG** | Core path parser M/L/H/V/C/Q/S/T/Z + extract/wrap; host open→shape `pathD` + export SVG |
| **P6-20/22 a11y** | OptionsBar/Toolbar/status zoom labels via `t()` |
| **Format honesty** | Matrix notes: host ImageBitmap open for JPEG/WebP/GIF; SVG R/W |
| Prior | Artboard seed/reparent dual-write · HDR write · BMP/TGA/ICO export |

## Tests

core svg **10** · ui svgImport **7** · openFormat + extraFormats + i18n

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** (honoured) |
| **6** | Formats · SVG path · artboards · menu i18n; CAF OUT | EXR/AVIF/APNG/zune-jpeg ADR-025 |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Blocked (cannot proceed autonomously)

1. **EXR / AVIF / APNG / core JPEG** — ADR-025 dep admission
2. **B.1 budgets** — formal B.4.6 reference laptop
3. **Phase 3 product-complete** — external #1/#6/#9
4. **iPad packaging** — human/macOS
5. **SVG arcs / full resvg** — ADR-025; path subset only
6. Host paint-mirror non-ULID arena reparent — by design (membership map)

## Decisions this wave

- SVG is path-geometry only (Spine-friendly, no raster engine dep). Arcs skipped adversarially.
- Host SVG open bakes stroke composite to first layer for present; each path is a shape layer with `pathD`.
- Format matrix distinguishes **core** capability vs **host** browser open paths (honest residual).
