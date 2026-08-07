# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (type re-edit · multi-layer convert · Electron recovery · CMM verify note)  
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

## This batch (2026-08-07 night)

### Live type re-edit (**P3-15/17**)
| Piece | Status |
|-------|--------|
| Double-click type layer | Layers panel → `beginTypeReedit` |
| Type ▸ Edit Type Layer | Command when active is live type |
| Flow | Clear content bounds → seed modal with typeMeta → recommit same layer |
| Shape | Live badge; re-edit deferred (bake message) |

### Convert multi-layer (**P3-23**)
| Piece | Status |
|-------|--------|
| Path | Solo each visible pixel/type/shape/SO → flatten → matrix convert → reload → restore vis |
| Honesty | Still not ΔE / not lcms2 |

### CMM verify note (**P3-23**)
| Piece | Status |
|-------|--------|
| `cmm_transform_available()` | `false` |
| `cmm_backend_id()` | `identity+matrix-host` |
| Decision | lcms2 **not** admitted; host matrix + core identity until qcms/lcms2 ADR-025 |

### Electron recovery (**P5-12 scaffold**)
| Piece | Status |
|-------|--------|
| `recovery.ts` | Fs store under userData/journals |
| Main boot | Scans dirty journals, logs |
| IPC | `psyclone:recovery-scan`, `journal-write`, `recovery-delete` |

### Text layout stubs
| Piece | Status |
|-------|--------|
| `textLayout.ts` | Half-em advances matching core stub (re-edit sizing) |

## Prior live
Profiles · TIFF/export · filters · float · Warp/Mask · Transform Sel · channels · journal · rasterize · SO · heal

## Next

1. Font face blob → rustybuzz real advances in paint path  
2. Shape geometry re-edit  
3. Renderer IPC to persist journal to Electron userData  
4. Phase 3 exit gate vs Phase 4 OpaqueBlock  
5. qcms ADR-025 admission if lcms2 wasm remains blocked  

## Windows note

`cargo test` bins may be App Control blocked; wasm-pack OK.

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
