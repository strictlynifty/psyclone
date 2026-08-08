# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (artboard dual-write · full menu i18n · B.1 honesty)
**Tip:** (post-commit) · branch `main`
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
| **P6-15 dual-write** | `psy_artboard_op` + host Move/new/delete sync to DocTree |
| **P6-20 menu i18n** | Full Electron menu item coverage via `t()` |
| **B.1 honesty** | report-phase5 reaffirm GAP (not PASS) |

## Tests

artboard core (11) · buildMenu · i18n · boundary includes `psy_artboard_op`

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** (honoured) |
| **6** | Formats · artboards dual-write · menu i18n · HDR; CAF OUT | EXR ADR-025; arena group reparent residual |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. EXR (ADR-025 escalate) — blocked on dep policy
2. B.1 measurement on formal B.4.6 reference laptop
3. Layer-arena group reparent (true nesting)
4. Host→core artboard list full bidirectional sync on open seed

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Artboard ops use coarse `psy_artboard_op` JSON (not new Command enum variants) — Rule 3 batch, avoids protocol explosion.
- Host membership remains UI source of truth; core dual-write is best-effort when wasm available.
