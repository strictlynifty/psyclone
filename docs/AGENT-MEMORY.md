# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (shape re-edit · journal IPC · host font faces · PHASE3-EXIT)  
**Tip:** `git log -1` · branch `main`  
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  

**Operator:** Prefer long autonomous runs / large phase chunks. Memory + main recover context.

---

## Session rule

Phase-scale chunks (not thin slices). Mockup tools = tool + testable behaviour. Never FlattenRgba on pan.

---

## Undo / Redo (**critical** — still fixed; do not regress)

| Rule | Detail |
|------|--------|
| What undoes | Paint-host tiles only (`UndoPaint` / `.psy` snapshot stack) |
| **Never** on undo | `openDocument` / `mirrorFromCoreLayers` |
| **Never** on undo | `replace_document_with_layers` in wasm |
| Empty stack | Status only — no structural change |
| Size patch | Only if workspace W/H actually changed |
| Package | Real opacity/blend/visible per layer |
| **Clear stack** | On ResetPaintWorkspace / ImportPsy |
| After undo | Re-apply mirror blend/opacity/vis onto paint host |
| Register | `registerOrReplaceCommand` for edit.undo/redo |

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`

---

## This batch (2026-08-07 late night)

### Shape re-edit (**P3-13**)
| Piece | Status |
|-------|--------|
| Double-click shape layer | `beginShapeReedit` |
| Layer ▸ Edit Shape Layer | Command |
| Flow | Clear tiles → restore kind/fill/stroke → drag recommits same layer |

### Host font metrics (**P3-16**)
| Piece | Status |
|-------|--------|
| `ensureHostFontRegistered` | Local Font Access → `document.fonts` |
| `measureHostAdvances` / `resolveAdvances` | Host or half-em stub |
| Type tool | Best-effort face register on activate |
| Type ▸ Load Host Font Face | Manual metrics probe |

### Journal IPC (**P5-12**)
| Piece | Status |
|-------|--------|
| Preload | `writeJournal`, `recoveryScan`, `recoveryDelete` |
| `saveJournal` | Dual-write localStorage + Electron when bridge present |
| File ▸ Scan Crash Journals | Status for Electron + local dirty |

### Phase 3 exit board
| Piece | Status |
|-------|--------|
| `docs/PHASE3-EXIT.md` | Honest criteria table — **Phase 3 not complete** |
| OpaqueBlock | `bagFromTier3Other` / expanded modelled keys (P4-01 scaffold) |

## Prior live
Type re-edit · multi-layer Convert · float · filters · export/TIFF · channels · SO · heal · journal CP

## Blockers (do not claim Phase 3 done)
1. lcms2 wasm / ΔE (exit #7)  
2. Corpus ≥100 (exit #10)  
3. Style 40-case / smart 12-stack measurement  
4. Automated kill/recovery e2e  

## Next
1. Wire OpaqueBag into PSD open/write path end-to-end  
2. rustybuzz face blob via wasm export (still core-only)  
3. Corpus growth + style fidelity benches  
4. Phase 4 OpaqueBlock productization  

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
