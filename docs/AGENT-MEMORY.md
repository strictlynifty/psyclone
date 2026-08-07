# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (multi-layer PSD export · LayerRgba query · Save As PSD)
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
| `PaintWorkspace::export_layer_rgba` | tight/full; style baked; opacity not baked |
| File ▸ Export as PSD | **Per-layer pixels** from paint host (tight bounds) |
| File ▸ Save As PSD / Save a Copy | Same path |
| Preserve bag | `remapPreserveToExportLayers` by index; single-layer still remaps to 0 |
| Writer | Negative layer count (transparency convention) |

### Prior still live
| Piece | Status |
|-------|--------|
| Style 40-case fidelity | Determinism only — **not** ±2/255 vs PS |
| style_stack bench | Scaffold; not ref-machine gated |
| OpaqueBag ingest | Light collect + session hold |

## Exit board (see PHASE3-EXIT.md)
- #1 Partial (harness, not ±2/255 vs PS)
- #7 Demoted CMM
- #8 Path 10k Pass
- #10 Corpus 200 synthetic Pass
- Product-complete: **NO**

## Next
1. PS-sourced style goldens (external — never self-bless)
2. Record style-stack on ref runner → gate
3. Layer masks / groups on PSD write
4. Interactive &lt;100 ms 60-layer paint path (exit #3)
5. Phase 4 EngineData / Blend If

## Verify

```powershell
node tools/psd-corpus/count.mjs
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
