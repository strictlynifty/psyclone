# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3-23 CMM UI · P3-30 export/TIFF · live type/shape meta · journal open)  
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

## This batch (2026-08-07 late)

### Colour management (**P3-23** provisional)
| Piece | Status |
|-------|--------|
| Assign Profile | Edit ▸ Assign Profile · sRGB / Adobe RGB / Display P3 / Untagged |
| Convert to Profile | Matrix approx on single-layer docs; multi-layer **tags only** (honest lcms2 deferral) |
| Module | `packages/ui/src/color/profileSession.ts` |
| Mirror | `document.colorSpace` string tag (no ICC bytes in React) |
| Core | Existing `cmm.rs` identity path; **lcms2 not linked** (wasm risk) |

### Codecs / export (**P3-30**)
| Piece | Status |
|-------|--------|
| Open TIFF | sniff + hand-rolled LE decode fallback |
| Export PNG/JPEG/WebP | File ▸ Export via flatten + canvas |
| Export TIFF | Hand-rolled LE RGB encoder |
| Quick Export / Export As | PNG |
| Define Pattern | Edit ▸ structure-only pattern store |

### Live type / shape markers
| Piece | Status |
|-------|--------|
| Mirror kinds | `type` \| `shape` + `typeMeta` / `shapeMeta` |
| Commit | Type/Shape tools set live kind after tile bake |
| Rasterize | Clears meta → `pixel` |

### Journal
| Piece | Status |
|-------|--------|
| On PSD open | clear + journalOpen |
| On type/shape commit | journalCommit |
| On close | journalClose |

## Prior (still live)
Filters · float panels · Warp/Type Mask · Transform Selection · Channels · snapshots · SO · heal · journal CP/recover · rasterize menu

## Next

1. rustybuzz live type re-edit path (not only meta)  
2. **lcms2 wasm32 verify hour** or formal qcms fallback ADR note  
3. Per-layer Convert when multi-layer  
4. Electron main recovery from journal (P5-12)  
5. Phase 3→4 gate: OpaqueBlock / corpus 200 when P3 MoSCoW done  

## Windows note

`cargo test` bins may be App Control blocked; wasm-pack builds OK.

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/ui-state test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
