# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (full toolbar tool i18n)
**Tip:** 86591c5 · branch `main`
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
| 86591c5 | **Full toolbar** tool.* labels (no null fallbacks) |
| `d6c6fd2` | Layers footer/mask; shape stroke; SF reorder; channels; info sampler |
| `6696255` | Shell chrome: tabs/dock/status/quick; Options FG/BG |
| `63765eb` | Options move/marquee; artboard dual-write+record; fix es dup keys |

## Tests

i18n **10** · layers · channelOps · AppShell/dock

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish (P6-20 chrome i18n ongoing) |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- Spanish stubs must not re-declare keys already in the es catalog (duplicate keys break vite/esbuild).
- Move-options artboard preset dual-writes core and records `newArtboard`.
- Shell chrome + Layers + Toolbar tools use `t()` EN catalog; partial locales fall back per-key.
- Toolbar LIVE_TOOLS always resolves labels via i18n keys (no null labelKey).
