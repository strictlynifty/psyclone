# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (core membership · menu i18n · open nest seed)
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
| **P6-15 core membership** | `Artboards.membership` HashMap + set/auto_nest/members APIs |
| **P6-15 open seed nest** | `collectMembershipFromLayerOrder` → host membership via name→mirror |
| **P6-15 nest export** | Member layers in open/close groups |
| **P6-20 menu i18n** | Electron `buildMenu` uses `t()` for top-level + common cmds |

## Tests

artboard core (11) · artboards PSD (7) · artboardsSession · buildMenu (3)

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Formats · artboards membership core+host · menu i18n · HDR; CAF OUT | EXR ADR-025; full layer-arena group reparent residual |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. EXR (ADR-025 escalate) — blocked on dep policy
2. Sync host membership ↔ core Document.artboards on paint host ops
3. B.1 on B.4.6 reference host
4. Remaining English-only menu items (filters, transform, etc.)

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Core membership is **parallel map** (layer id string → board id), not Layer.position parent — avoids forcing paint-host reparent.
- Open membership uses **layer names** as keys from PSD order; host remaps to mirror ULIDs when names unique.
