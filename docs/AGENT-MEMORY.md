# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Color Range i18n · History/modals · layer rename record)
**Tip:** `692b7e5` · branch `main`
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
| `cca0c74` | Layer rename record; History/PsdPreflight/Indexed/Bitmap/Liquify/BlurGallery/SaM i18n |
| `692b7e5` | Color Range dialog i18n |
| Prior | batch `{action}` · Filter Gallery · Automate dialogs |

## Tests

i18n **7** · liquify **6** · blurGallery **2** · indexedHost **10** · layers **3** · colorRange **3**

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
- Layers panel rename records `setLayerName` while Actions Record is on.
