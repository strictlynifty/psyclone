# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (type cat7 · font LFA metrics · mask dens/feath write · auto-checkpoint · style_stack baseline)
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

### Exit #5 type cat 7 structural
| Piece | Status |
|-------|--------|
| `typeCorpusCat7` | 8 kinds: point/para/multi/rtl/cjk/warp/on_path |
| INV-30 run coverage | tests |

### Exit #6 font fallback metrics
| Piece | Status |
|-------|--------|
| `FallbackMetrics` / `metrics()` | tofu rate, per-face hits |
| emoji+CJK zero-tofu under default **policy** | unit tests; 3-OS host faces still open |

### Mask params write
| Piece | Status |
|-------|--------|
| density/feather in PSD mask record | flags bit4 + pflags |
| export passes density/feather | LIVE |

### Exit #9 auto-checkpoint
| Piece | Status |
|-------|--------|
| `maybeAutoCheckpoint` every 8 paint commits | with .psy blob |

### Exit #11 baseline scaffold
| Piece | Status |
|-------|--------|
| `crates/psyclone-bench/baselines/style_stack.json` | null p50/p95 until ref machine |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 external PS goldens
- #3 measured wall-clock
- #6 3-OS tofu proof
- #9 Electron kill e2e
- #11 ref-machine gate

## Next
1. External PS style goldens
2. Ref-machine interactive + style_stack numbers
3. Electron kill e2e
4. Phase 4 after exit honesty

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
