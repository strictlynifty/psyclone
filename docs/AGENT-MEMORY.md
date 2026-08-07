# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (multi-layer PSD + groups · LayerRgba · Save As)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs / large phase chunks. Memory + main recover context.

---

## Session rule

Phase-scale chunks (not thin slices). Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.
**Never bless style goldens from self** (Spine trap).

---

## Undo / Redo (**critical**)

| Rule | Detail |
|------|--------|
| What undoes | Paint-host tiles only |
| **Never** on undo | `openDocument` / `mirrorFromCoreLayers` / wasm replace_document |
| Clear stack | Reset / ImportPsy |
| Register | `registerOrReplaceCommand` edit.undo/redo |

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This batch

### Multi-layer PSD export (**P2-32 / P2-35 / P4-01**)
| Piece | Status |
|-------|--------|
| `Query::LayerRgba` | Protocol + wasm + shared-types |
| `export_layer_rgba` | tight/full; style baked; opacity not |
| File ▸ Export / Save As / Save a Copy PSD | Per-layer pixels + **lsct group markers** from mirror tree |
| `flattenMirrorToPsdWriteOrder` | divider → children → open folder |
| Preserve bag | index remap; multi-layer + groups |
| Writer | Negative layer count (transparency) |

### Still open (exit honesty)
| Gate | Status |
|------|--------|
| Style ±2/255 vs PS | **External goldens only** |
| Interactive #3 paint | ROI present exists; not product-gated |
| Masks on PSD write | Not yet |
| Product-complete Phase 3 | **NO** |

## Next
1. PS-sourced style goldens (external)
2. Layer mask channel write on export
3. style-stack ref-machine gate
4. Interactive 60-layer paint &lt;100 ms proof
5. Phase 4 EngineData / Blend If

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
