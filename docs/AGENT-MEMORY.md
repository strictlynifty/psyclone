# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (artboard nest export · i18n tools · a11y labels)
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
| **P6-15 nest export** | Member layers nested inside artboard open/close groups on PSD export |
| **P6-15 membership** | layer→artboard map on Move auto-nest |
| **P6-11 TGA/ICO** | Read+write both |
| **P6-20 / P6-22** | Tool labels + shell aria-labels via i18n |

## Tests

artboards nest (6) · artboardsSession · AppShell · i18n

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Formats · artboards nest export · comps · i18n/a11y · HDR; CAF OUT | EXR ADR-025; core arena reparent residual |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. EXR (ADR-025 escalate) — blocked on dep policy
2. Core Document.artboards membership + group reparent (mirror tree)
3. B.1 on B.4.6 reference host
4. Full menu-string i18n pass

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Export nesting is **write-order only**: open(artb) · members · close; unassigned layers after all boards.
- Host membership Map still authoritative; core Document.artboards is geometry list, not layer parents.
