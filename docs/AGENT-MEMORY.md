# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (script API · Window menu · dialog a11y)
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
| **P6-05/06 script API** | Expanded RECORDABLE + DocumentHandle facade; smoke 23 cmds |
| **Window menu** | Actions, Comps, Artboards, Properties, Color, Channels + `window.artboards` cmd |
| **P6-22 dialog a11y** | AdjustDialogs + Batch/IP keys via `t()` |
| Prior | Electron Export/Automate · human-required · SVG · CLI 500 |

## Tests

script smoke · buildMenu · i18n

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**. Continue unblocked residual only.

## Decisions

- Script allow-list is the security boundary (not eval of arbitrary commands).
- DocumentHandle is a thin facade over ScriptHost.runCommand (Rule 3 batch).
- Window.artboards focuses panel via psy:focus-panel same as other panels.
