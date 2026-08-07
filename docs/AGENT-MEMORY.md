# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (RLE write · style goldens path · recovery boot · fidelity harness)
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

### PSD write RLE (PackBits)
| Piece | Status |
|-------|--------|
| `packbitsEncodeRow` / `encodeChannelRle8` | LIVE |
| Writer prefers RLE when smaller | LIVE |
| Round-trip tests | solid layer shrinks + decode |

### Exit #1 external goldens path
| Piece | Status |
|-------|--------|
| `PSYCLONE_STYLE_GOLDENS` env | inventory + compare case-N.out.rgba ≤2 |
| Self-bless | **forbidden** |

### Exit #9 boot recovery surface
| Piece | Status |
|-------|--------|
| AppShell after core ready | status if journal dirty / Electron dirty |

### Fidelity harness
| Piece | Status |
|-------|--------|
| `psd-ts/test/fidelityHarness.test.ts` | groups+mask+psyS |
| `tools/psd-fidelity/run.mjs` | vitest driver |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 needs external PS goldens + outs
- #3 not measured wall-clock
- #9 no Electron process-kill e2e

## Next
1. Drop external PS goldens into PSYCLONE_STYLE_GOLDENS
2. Ref-machine interactive measurement
3. Electron kill e2e
4. Phase 4 after exit honesty

## Verify

```powershell
node tools/style-fidelity/run.mjs
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
