# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (Actions panel + liquify mesh play)
**Tip:** *(pin after commit)* · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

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
| **Actions panel** | Window ▸ Actions + record/play host; demo visibility action |
| **liquifyCommit play** | `apply_liquify_mesh` + mesh JSON in `play_action_with_paint` |
| **Prior** | `4d075bc` A6 RT · .psy depth · paintStroke dabs |

## Tests

play_with_paint_liquify · actionsSession · prior present/stroke/u16

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | Desktop + Proxy + multi-OS ICC + U16 paint + A6 RT alloc | B.1 hard **GAP** |
| **6** | Actions UI + paint filter/stroke/liquify play · Liquify/Blur/soft-proof; CAF OUT | No public PS corpus |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Full GPU composite IR (blend passes into A6 RT; still clear-only exercise)
2. Auto-record live paintStroke dabs into Actions when recording
3. F32 paint host (Phase 6 residual)
4. Wasm/napi export of play_action_with_paint for script host

external **#1/#6/#9**; iPad packaging (human/macOS)
