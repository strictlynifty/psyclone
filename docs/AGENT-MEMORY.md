# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (psyS re-import · interactive budget harness)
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

### psyS style round-trip
| Piece | Status |
|-------|--------|
| Ingest `psyS` → `styleJson` | extract + adversarial garbage reject |
| `ImportLayerStyle` command | core import_layer_style_json |
| Open PSD | load style after pixels |
| MODELLED `psyS` | not in preserve bag |

### Interactive #3 harness
| Piece | Status |
|-------|--------|
| `tools/interactive-budget/run.mjs` | synthetic cost model (ROI under 100ms claimed only as model) |

### Prior
Masks density/feather · paint-on-mask · multi-layer PSD · journal strokes

## Exit honesty
Product-complete Phase 3: **NO**
- #1 ±2/255 vs PS external only
- #3 synthetic model ≠ measured wall-clock
- #9 journal stronger; Electron kill e2e open

## Next
1. External PS style goldens
2. Ref-machine measured interactive gate
3. Electron kill e2e
4. Phase 4 after exit honesty

## Verify

```powershell
node tools/interactive-budget/run.mjs
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
