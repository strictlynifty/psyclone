# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (HDR write · BMP/TGA/ICO/HDR export · artboard dual-write)
**Tip:** `a13288d` · branch `main`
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
| **P6-15 open seed** | Host open → `psy_artboard_op` `seed` + `reparent` / `clear` into DocTree |
| **P6-15 arena reparent** | `reparent_members_into_groups` mints top-level groups + reparents ULID members |
| **P6-15 dual-write surface** | new/delete/rename/setBackground/setPreventNest + Move autoNest |
| **P6-20/22 panel** | Artboards aria + bg labels via `t()` |
| **P6-11 HDR write** | `encode_hdr_rgba8` + host export BMP/TGA/ICO/HDR |
| Prior: membership dual-write · menu i18n · B.1 honesty GAP |

## Tests

artboard core **14** · hdr encode roundtrip · ui extraFormats 5 · artboards+i18n

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** (honoured) |
| **6** | Formats (HDR R/W) · artboards seed/reparent · menu i18n; CAF OUT | EXR/AVIF/APNG ADR-025 |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Blocked (cannot proceed autonomously)

1. **EXR / AVIF / APNG / JPEG decode** — ADR-025 dep admission required
2. **B.1 budgets** — formal B.4.6 reference laptop measurement
3. **Phase 3 product-complete** — external #1 style goldens (never self-bless) · #6 3-OS glyph proof · #9 packaged Electron kill
4. **iPad packaging** — human/macOS
5. Host paint-mirror layer ids (non-ULID) cannot arena-reparent — by design; membership map + export nest cover it

**Unblocked residual on main is exhausted** for this wave without inventing scope or reopening ADRs.

## Decisions this wave

- Artboard ops use coarse `psy_artboard_op` JSON (not new Command enum variants) — Rule 3 batch, avoids protocol explosion.
- Host membership remains UI source of truth; core dual-write is best-effort when wasm available.
- Open seed: host session first, then bulk `seed` + best-effort `reparent` (skip non-parseable layer ids, no panic).
- Artboard groups stay top-level; group-under-group reparent refused (artboard nest ban).
