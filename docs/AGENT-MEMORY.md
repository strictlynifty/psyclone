# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Channels/Prefs/Options bar · fix es dup keys)
**Tip:** `63765eb` · branch `main`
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
| `b02d0f5` | Channels, Preferences interface, colour settings, layers eye a11y |
| `63765eb` | Options bar move/marquee hints; Move artboard dual-write+record; **fix es duplicate keys** |
| Prior | Type/Character/Paths/SF |

## Tests

channelOps **12** · i18n **7** · applyChromePrefs **4** · layers **3**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Opacity/fill Actions: pointerup/blur/keyup commit once per value (`lastCommitted*`).
- Spanish stubs must not re-declare keys already in the es catalog (duplicate keys break vite/esbuild).
- Move-options artboard preset dual-writes core and records `newArtboard`.
