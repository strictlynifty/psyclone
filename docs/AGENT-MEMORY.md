# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (opacity scrub no-spam · script record · props/adjust i18n)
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
| **Opacity scrub no-spam** | `coreSetLayerBlend({ record:false })` on drag; record once on pointerup |
| **Script record fallbacks** | setLayerOpacity/Visible/Name/BlendMode host record when core misses |
| **Properties / Color / Adjust i18n** | Panel labels, FG/BG, all Adjust Cancel/OK |
| Prior | host opacity path · Layer Style · Navigator/prefs |

## Tests

uiScriptBridge **8** · adjustDialogs **15** · layers · i18n · corePaint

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
- Script handlers record seed commands when Record is on and core did not already record.
