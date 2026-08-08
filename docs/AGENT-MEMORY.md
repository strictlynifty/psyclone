# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Properties type-meta · Adjust · OptionsBar · toolbar)
**Tip:** 0481a37 · branch `main`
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
| 0481a37 | Properties type-meta labels (props.*) |
| `0aa438b` | Adjust dialog titles + Navigator + es tool/tabs |
| `5bfa6b4` | OptionsBar tool control labels + selects |
| `86591c5` | Full toolbar tool.* labels |
| `d6c6fd2` | Layers footer/mask; shape stroke; SF; channels |
| `6696255` | Shell chrome tabs/dock/status/quick |

## Tests

i18n **10**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish (P6-20 chrome largely wired) |

## Blocked

See **`docs/human-required.md`** — Phase 3 product-complete needs PS style goldens, 3-OS fonts, packaged kill.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- Spanish stubs must not re-declare keys already in the es catalog (duplicate keys break vite/esbuild).
- Toolbar LIVE_TOOLS always resolves labels via i18n keys (no null labelKey).
- OptionsBar control labels reuse a11y.* where identical; options.* for tool-specific chrome.
- Adjust dialog visible titles use same `dlgLabel(dialog.*)` as aria-labels.
