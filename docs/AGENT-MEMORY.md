# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (History/PsdPreflight/modals i18n + layer rename record)
**Tip:** *(after commit)* · branch `main`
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
| **Layer rename record** | Layers panel double-click rename → `setLayerName` while Record on |
| **History i18n** | Panel header, actions, journal/pins chrome |
| **PsdPreflight i18n** | Dialog + message table via catalog (EN fallback) |
| **Indexed/Bitmap i18n** | Titles, options, OK/Cancel |
| **Liquify / Blur Gallery / SaM i18n** | Modal chrome + aria |
| Prior | batch `{action}` · Filter Gallery · Automate dialogs |

## Tests

i18n **7** · liquify **6** · blurGallery **2** · indexedHost **10** · layers **3** · filterGallery **2**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Preflight messages use catalog keys with English TABLE_EN fallback when `t()` returns the key.
- Tool-kind labels in Liquify/SaM stay English product tokens (forwardWarp, brush, …).
