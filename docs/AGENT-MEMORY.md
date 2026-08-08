# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Patch heal + sample-all · P3-22 close-out)
**Tip:** (set after commit) · branch `main`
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

## This batch (large)

| Piece | Status |
|-------|--------|
| **P3-22 Patch heal** | LIVE: `patch_ex_rgba8` mean-bias heal + sel A8 + sample-all composite source |
| Protocol `PatchSelection` | `heal` + `sample_all_layers` (serde default) |
| Session/wasm/corePaint | Wired; Edit ▸ Patch Selection (Heal)… + Heal Patch ←/↑ |
| Clone Stamp Sample All + Aligned | LIVE (prior) |
| Spot Create Texture · Heal Aligned | LIVE (prior) |
| Red Eye CC + pupil size | LIVE (prior) |
| History snapshots menu | LIVE (prior) |

## Tests

`patch_selection_*` (3 session) · `patch_ex_*` / `patch_copies` (heal kernel)

## Exit honesty

Product-complete Phase 3: **NO**
- #1 PS style goldens (never self-bless)
- #6 3-OS glyph render proof
- #9 packaged Electron taskkill / packagedGuiKill

## Next unblocked (large)

- Content-Aware fill / Patch Content-Aware depth (if still in P3-22/fill scope without ADR)
- Channels panel depth (P3-24) if gaps remain
- Type outline raster when FreeType-class admitted (ADR-025)
- #1 / #6 / #9 external
