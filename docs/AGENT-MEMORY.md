# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (style fidelity harness · style-stack bench · Export PSD + preserve)  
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

### Style fidelity harness (exit #1 partial)
| Piece | Status |
|-------|--------|
| `style/fidelity.rs` | **40 cases** × 10 effect kinds; determinism + expand≥0 |
| `tools/style-fidelity/run.mjs` | Documents how to run; VS PS **not** claimed |
| Command | `cargo test -p psyclone-core style::fidelity` |

### style-stack bench (exit #11 scaffold)
| Piece | Status |
|-------|--------|
| `benches/style_stack.rs` | ten-effects/256, 20×ten/128, 40-case/64 |
| `cargo bench -p psyclone-bench --bench style_stack` | Not CI-gated until ref machine |

### Export PSD + session preserve (P4-01)
| Piece | Status |
|-------|--------|
| `preserve/sessionPreserve.ts` | Hold bag from PSD open (not React) |
| File ▸ Export as PSD | Flatten composite + remap preserve → layer 0 re-emit |
| File ▸ Preserve Bag Status | Diagnostics |
| New document | Clears bag |

### Interactive scaffold (exit #3)
| Piece | Status |
|-------|--------|
| `interactiveBudget.test.ts` | 60×12 smart-filter ops under 5s JS budget |

## Exit board (see PHASE3-EXIT.md)
- #1 Partial (harness, not ±2/255 vs PS)  
- #7 Demoted CMM  
- #8 Path 10k Pass  
- #10 Corpus 200 synthetic Pass  
- Product-complete: **NO**

## Next
1. PS-sourced style goldens (external)  
2. Record style-stack on ref runner → gate  
3. Multi-layer PSD export with real per-layer pixels  
4. Phase 4 EngineData / Blend If  

## Verify

```powershell
node tools/psd-corpus/count.mjs
node tools/style-fidelity/run.mjs
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
