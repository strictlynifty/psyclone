# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (mask paint · Reveal/Hide/Apply · Layers footer)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs / large phase chunks.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This session shipped

### Layer mask UX (mockup Layer Mask menu)
| Piece | Status |
|-------|--------|
| Reveal All / Hide All / Apply / Delete / from Selection | Layer ▸ Layer Mask |
| Paint on Layer Mask toggle | pixels ↔ mask target |
| PaintLayerMaskDab | soft circular dab on A8 mask |
| Brush/eraser when target=mask | reveals (255) / hides (0) |
| Layers panel footer | mask + Msk paint toggle |

### Prior (still live)
Multi-layer PSD + groups + masks −2 · empty flatten skip · 40-case style harness

## Exit honesty
Product-complete Phase 3: **NO**
- #1 ±2/255 vs PS: external only
- #3 60L wall-clock: not product-gated
- #7 CMM demoted

## Next
1. External PS style goldens
2. Mask density/feather + thumbnail chip
3. Ref-machine interactive gate
4. Phase 4 after exit honesty

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
