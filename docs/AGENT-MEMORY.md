# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (command palette · actions blend record)
**Tip:** *(pin after commit)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  
**Human blockers:** [`docs/human-required.md`](human-required.md)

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
| **Command palette** | `edit.commandPalette` · Ctrl/⌘+P · Edit menu · fuzzy list from registry |
| **Actions record** | opacity/blend via `coreSetLayerBlend` when recording |
| Prior | Actions↔script bridge · filter/resize · fill menus · human-required |

## Tests

commandPalette **2** · buildMenu

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**. Product-complete remains human-gated; agent continues discoverability + play/record fidelity.

## Decisions

- Palette uses `allCommands()` only (no second registry).
- Ctrl/⌘+P matches `02` keyboard table (preventDefault so browser print does not steal).
