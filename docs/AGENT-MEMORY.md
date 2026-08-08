# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (Global Light P3-07 · EngineData cat7 composites · prior kill/font/smart)
**Tip:** `git log -1` · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off).

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## Shipped (this continuation)

### P3-07 Global Light
| Piece | Status |
|-------|--------|
| PaintWorkspace.global_light + set_global_light | LIVE |
| Flatten uses doc light (not always default) | LIVE |
| Command SetGlobalLight (protocol + wasm + TS) | LIVE |
| Layer Style dialog angle/altitude + Apply | LIVE |
| Menu Layer ▸ Layer Style ▸ Global Light default | LIVE |

### Exit #5 type EngineData structural
| Piece | Status |
|-------|--------|
| typeCorpusCat7WithEngineData composites | LIVE |
| shouldInvalidateRendered (P4 preview) | LIVE |

### Prior (still true)
| Exit #3 ROI | 15.96 ms PASS |
| Exit #11 style_stack | baselines recorded |
| Exit #9 FS kill e2e | pass; GUI kill open |
| Exit #6 Win fonts | present; 3-OS open |
| Exit #2 smart filters | unit pass |

## Exit honesty
Product-complete Phase 3: **NO**
- #1 PS goldens ±2/255
- #6 3-OS tofu glyph proof
- #9 packaged GUI taskkill
- #5 full EngineData grammar (composites structural only)

## Verify

```powershell
$env:PATH = "C:\Users\CW\.cargo\bin;" + $env:PATH
cargo test -p psyclone-core --lib global_light
npx pnpm@10 exec vitest run --project ui packages/ui/test/typeCorpusCat7.test.ts
node tools/electron-kill-e2e/run.mjs
```
