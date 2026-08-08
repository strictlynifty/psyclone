# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (actions↔script bridge · filter/resize script ops)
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
| **Actions play** | Unified with `createUiScriptHandler` (no duplicate partial handler) |
| **Script filter/resize** | Real core paint filter + workspace resize |
| **Play Current Action** | Automate menu + current selection APIs |
| Prior | fill menus · PNG-in-ICO · human-required · script JSON |

## Tests

uiScriptBridge **4** · buildMenu

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- One play path for Actions + JSON scripts reduces drift (adversarial: single allow-list).
- paintStroke/liquify still honesty-only without dab arrays / mesh commit.
