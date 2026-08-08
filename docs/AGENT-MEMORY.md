# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P6-14 1065+cmls export pairing)
**Tip:** (update after commit) · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4

**Operator:** Prefer long autonomous runs. **Cargo free** (SAC Off). Large batches preferred.

---

## Session rule

Never FlattenRgba on pan. **Never bless style goldens from self.**
Undo: paint tiles only — never openDocument/mirrorFromCoreLayers.

---

## Deploy

**https://ps.strictlynifty.xyz** · `github.com/strictlynifty/psyclone` `main`
Deploy: `pnpm build:wasm[:fast]` → `@psyclone/web` build → `node tools/web-deploy.mjs`
pnpm path: `%LOCALAPPDATA%\pnpm\.tools\pnpm\10.28.0\bin\pnpm.CMD`

---

## This batch

| Piece | Status |
|-------|--------|
| **P6-14 Layer Comps 1065+cmls write** | `layerComps.ts` encode IR 1065 + per-layer `cmls` in `shmd`; export path writes both or neither; preserve bag does not clobber our `shmd` |
| **Boundary codegen** | Regenerated `boundary.ts` so `psy_play_action` is in `BOUNDARY_SITES` (08 §B.4.5) |
| **Prior UI** | Comps panel + session; Indexed/Bitmap + FS dither (`515f783`) |

## Tests

layerComps (4) · crossings (after codegen) · compsSession

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · comps UI+export · Indexed/Bitmap · HDR; CAF OUT | No public PS corpus; Adobe field-for-field 1065 progressive |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. Palette editor UI for Indexed (P6-13 residual)
2. B.1 on B.4.6 reference host; EXR (ADR-025)
3. Optional: comps read path + Adobe open smoke when PS available

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Host ULID layer ids map to synthetic PSD `LyrI` = 1..n export order (not ULID hash) so cmls stays stable across re-export of same write order.
- Pairing rule absolute: incomplete pair → skip both halves and status-note; never write 1065 alone.
