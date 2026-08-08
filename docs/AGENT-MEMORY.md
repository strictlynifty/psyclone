# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (UI script bridge · Image Mode menu · proof status)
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
| **P6-05 UI script bridge** | `createUiScriptHandler` + `runUiScriptJson`; Automate ▸ Run Script (JSON) |
| **@psyclone/scripting** | workspace package.json; ui depends on it |
| **Image Mode menu** | Electron Mode submenu (RGB/Gray/bits/Indexed/Bitmap) |
| **Proof status** | Status bar `proof off` / `proof+gamut+paper` |
| Prior | proof/filter menu · recordability 33 · Export/Automate · human-required |

## Tests

uiScriptBridge **3** · buildMenu · scripting smoke

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Scripts are **JSON steps only** (no eval); allow-list is security boundary.
- UI bridge best-effort: pixel paintStroke/liquify accepted as status no-ops on headless path.
- Workspace `@psyclone/scripting` is internal (not ADR-025 third-party dep).
