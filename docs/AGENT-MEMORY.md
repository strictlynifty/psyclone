# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (mask density/feather · style psyS · journal strokes · mask chip)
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

### Mask density / feather
| Piece | Status |
|-------|--------|
| `LayerMaskMeta` | density 0..=255, feather px |
| SetLayerMaskParams | command + Layer Mask menu presets |
| Flatten | density scales mask; feather box-avg ±r |
| Layers chip | ▦ when `hasLayerMask` |

### Style export snapshot
| Piece | Status |
|-------|--------|
| `Query::LayerStyleJson` | paint-host style → JSON |
| PSD export `psyS` tag | Psyclone snapshot (not PS lfx2) |

### Crash journal exit #9
| Piece | Status |
|-------|--------|
| paint/mask stroke → journalCommit | dirty until close/checkpoint |
| unit test paint-stroke chain | LIVE |

### Prior
Multi-layer PSD · groups · masks · paint-on-mask · empty flatten skip

## Exit honesty
Product-complete Phase 3: **NO**
- #1 ±2/255 vs PS external only
- #3 60L wall-clock not product-gated
- #9 journal stronger; Electron kill e2e still open

## Next
1. External PS style goldens
2. Import `psyS` on open → reapply style
3. Ref-machine interactive gate
4. Phase 4 after exit honesty

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
