# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (dodgeBurn/definePattern + prior tools)
**Tip commit:** `(pending)` · branch `main`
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
| (this) | **dodgeBurn**, **definePaintPattern** (+ mergeDown dual-write hook) |
| 5f89356 | smudge / redEye / backgroundEraser |
| bd931c1 | cloneStamp / healBrush / spotHeal |
| c8806a0 | rasterizeLayerStyle + extra channels |
| cac9e03 | setLayerStyle |
| Prior | channel/patch/light/pattern + select suite + path/fade |

## Tests

recordability **91** · script smoke **81** · dodgeBurn + definePattern play green

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Toolbar flyouts; selection/masks/gradient/paths/fade/styles residual.
- definePaintPattern records rgbaB64; fillPaintPattern may also inline-define.
- dodgeBurn amount 0..=1; selection-masked on paint host.
- mergeDown: core dual-write; menu path uses `record:false` + intoLayerId params.
- After corePlayAction: mirror re-read store each step.
