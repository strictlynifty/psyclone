# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (OptionsBar labels · full toolbar · layers)
**Tip:** 5bfa6b4 · branch `main`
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

## This session (landed)

| Commit | Piece |
|--------|--------|
| 5bfa6b4 | **OptionsBar** brush/heal/patch/shape labels + select options |
| `86591c5` | Full toolbar tool.* labels |
| `d6c6fd2` | Layers footer/mask; shape stroke; SF; channels; info |
| `6696255` | Shell chrome tabs/dock/status/quick |

## Tests

i18n **10** · layers · channelOps · AppShell

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish (P6-20 chrome) |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- Spanish stubs must not re-declare keys already in the es catalog (duplicate keys break vite/esbuild).
- Move-options artboard preset dual-writes core and records `newArtboard`.
- Toolbar LIVE_TOOLS always resolves labels via i18n keys (no null labelKey).
- OptionsBar control labels reuse a11y.* where identical; options.* for tool-specific chrome.
