# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (opacity scrub no-spam · script record · Info i18n)
**Tip:** `1da6cf8` · branch `main`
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
| `2b70f44` | Opacity scrub no-spam (`record:false` + pointerup); script record fallbacks; Props/Color/Adjust i18n |
| `1da6cf8` | Info panel document/pointer/sampler chrome i18n |
| Prior | host opacity · Layer Style · Navigator |

## Tests

uiScriptBridge **8** · adjustDialogs **15** · infoFormat **2** · i18n **7**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 · residual polish |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Slider scrub must not append one Actions step per `input` event; only commit (pointerup) records.
- `coreSetLayerBlend({ record: false })` for live scrub; default `record` remains true for scripts/menus.
- Script handlers record seed commands when Record is on and core did not already record.
