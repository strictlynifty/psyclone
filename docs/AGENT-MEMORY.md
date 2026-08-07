# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (P3 filters + journal + rasterize + PSD tier3/29)  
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

## This batch (2026-08-07 evening)

### Filters / Adjustments (**P3-19 / P3-20**)
| Piece | Status |
|-------|--------|
| Full-res **Posterize / Threshold / Invert / ChannelMixer** | Rust `KernelId` + `apply_filter` + TS `PaintFilterName` |
| Surface Blur / Radial Blur / Dust & Scratches | Kernel approx LIVE |
| Image ▸ Adjustments | Destructive apply on active layer (not LayerThumb) |
| Display LUT preview | Still available as posterizePreview |

### Journal (**P3-26**)
| Piece | Status |
|-------|--------|
| Core | `CrashJournal` already in Rust |
| TS host | `history/crashJournal.ts` · localStorage · checkpoint psy |
| Commands | File ▸ Journal Checkpoint / Recover from Journal Checkpoint |
| History panel | Journal CP + Recover buttons + status line |

### Rasterize (**P3-31**)
| Piece | Status |
|-------|--------|
| Layer / Type / Shape / Smart Object / All | Layer ▸ Rasterize menu family |

### PSD (**P3-28 / P3-29**)
| Piece | Status |
|-------|--------|
| Tier3 read | lnk2/lnkE/lnkD + richer `tier3Summary` / `hasTier3Content` |
| Modelled write | posterize/threshold/hue descriptors · shape fill/stroke tags |

### Prior (still live)
Float panels · Warp/Type Mask · Transform Selection · Channels · History snapshots · SO · heal · magnetic/QS · shapes · type

## Next

1. Live type/vector layers (not raster bake) / rustybuzz faces  
2. P3-23 colour management — **verify lcms2 wasm first hour**  
3. Journal auto-checkpoint on paint strokes (host integration)  
4. P3-30 TIFF/WebP/GIF  
5. Wire journal into Electron main recovery (P5-12 path)  

## Windows note

`cargo test` binaries may be blocked by App Control (os error 4551). `cargo build` / wasm-pack still work.

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
node tools/psd-corpus/harvest.mjs --strict
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
git push origin main
```
