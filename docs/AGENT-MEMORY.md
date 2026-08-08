# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (dup/delete dual-write + smart-object Actions)
**Tip commit:** `9746c20` · branch `main`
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
| 9746c20 | duplicateLayer / deleteLayer core dual-write |
| efceffc | **snapshot/clear/restoreSmartSource**, **reevalSmartFilters**, **set/clearSmartFilterMask** |
| 5c73b92 | dodgeBurn / definePaintPattern |
| 5f89356 | smudge / redEye / backgroundEraser |
| bd931c1 | cloneStamp / healBrush / spotHeal |
| Prior | style/channels/patch/light/pattern + select suite |

## Tests

recordability **97** · script smoke **87** · SO snapshot/restore + reeval best-effort green

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Smart Object Actions: snapshot converts; clear rasterizes SO body; restore reloads source; reeval is best-effort without body.
- setSmartFilterMask requires selection + SO source; best-effort on play.
- definePaintPattern embeds rgbaB64; dodgeBurn amount 0..=1.
- mergeDown: core dual-write; menu uses record:false + intoLayerId.
- After corePlayAction: mirror re-read store each step.
