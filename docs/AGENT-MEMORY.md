# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (layer masks · multi-layer PSD · empty flatten skip)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs / large phase chunks. Memory + main recover context.

---

## Session rule

Phase-scale chunks. Never FlattenRgba on pan. **Never bless style goldens from self.**

---

## Undo / Redo (**critical**)

| Rule | Detail |
|------|--------|
| What undoes | Paint-host tiles only |
| **Never** on undo | `openDocument` / `mirrorFromCoreLayers` / wasm replace_document |

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This session shipped

### Layer masks (PSD channel −2)
| Piece | Status |
|-------|--------|
| Paint host `layer_masks` A8 | multiply alpha on flatten |
| Commands | SelectionToLayerMask / ClearLayerMask / LoadLayerMask |
| Query | LayerMask (tight/full) |
| PSD write | mask record 20B + channel −2 |
| PSD open | ingest `maskA8` → LoadLayerMask |
| UI | Layer ▸ Add Layer Mask from Selection / Delete |

### Multi-layer PSD (prior)
LayerRgba · groups lsct · preserve by index · Save As

### Interactive #3 partial
empty-layer skip · ROI present · wall-clock scaffold tests (not product gate)

## Exit honesty
Product-complete Phase 3: **NO**
- #1 ±2/255 vs PS: external goldens only
- #3 wall-clock 60L: not CI-proven
- #7 CMM demoted MVP-0

## Next
1. PS style goldens (external)
2. Interactive wasm wall-clock harness on ref machine
3. Paint mask (brush on mask) / density-feather
4. Phase 4 after exit honesty

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
