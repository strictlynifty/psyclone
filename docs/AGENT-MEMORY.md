# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-07 (multi-layer PSD + groups · empty-layer flatten skip)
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

## This session shipped

### Multi-layer PSD (**P2-32 / P2-35 / P4-01**)
| Piece | Status |
|-------|--------|
| `Query::LayerRgba` | tight/full per-layer RGBA |
| Export / Save As / Save a Copy PSD | multi-layer pixels + **lsct groups** |
| `flattenMirrorToPsdWriteOrder` | divider → children → open |
| Preserve bag | multi-layer index remap |
| Writer | negative layer count |

### Interactive exit #3 partial
| Piece | Status |
|-------|--------|
| `flatten_rgba` empty skip | transparent ROI layers without styles skipped |
| ROI present | already live (`preferDirty`) |
| Product gate 60L &lt;100ms | **not** CI-proven |

## Blocked / external
1. **PS style goldens** (±2/255) — never self-bless
2. **style_stack** ref-machine gate
3. Layer **masks** on write (no paint mask store yet)
4. Kill e2e Electron recovery
5. Photoshop-provenance corpus (synthetic ≠ public PS)

## Next
1. External PS goldens for styles
2. Mask channel model + export
3. Interactive wall-clock harness
4. Phase 4 EngineData / Blend If (after exit honesty)

## Verify

```powershell
npx pnpm@10 --filter @psyclone/ui test
npx pnpm@10 --filter @psyclone/psd-ts test
npx pnpm@10 build:wasm:fast
npx pnpm@10 --filter @psyclone/web build
node tools/web-deploy.mjs
```
