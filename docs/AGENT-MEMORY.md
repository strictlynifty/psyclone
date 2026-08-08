# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (P6-13 palette editor + P6-14 1065+cmls)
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
| **P6-13 palette editor** | Indexed Color dialog (adaptive/gray/custom, FS dither); Bitmap threshold + Bayer; `indexedHost.ts` |
| **P6-14 Layer Comps 1065+cmls write** | `230ca34` encode IR 1065 + per-layer `cmls`/`shmd` together or neither |
| **Boundary codegen** | `psy_play_action` in `BOUNDARY_SITES` |

## Tests

indexedHost (9) · layerComps (4) · crossings

## Phase map (honest)

| Phase | Code surface | Product-complete |
|-------|--------------|------------------|
| **3** | Feature residual largely closed | **NO** — #1/#6/#9 external |
| **5** | A6 IR + U16/F32 | B.1 hard **GAP** |
| **6** | Actions · comps export · Indexed palette editor · HDR; CAF OUT | No public PS corpus; full Indexed *mode* (not just destructive quantize) residual |

## Exit honesty (Phase 3 product-complete)

**NO** — #1 style goldens · #6 3-OS glyphs · #9 packaged kill

## Next unblocked

1. B.1 on B.4.6 reference host (perf honesty)
2. EXR (ADR-025 tier — escalate if new dep)
3. Optional: comps read path + Adobe open smoke when PS available
4. Halftone screen residual for Bitmap (classical screen angles)

external **#1/#6/#9**; iPad packaging (human/macOS)

## Decisions this wave

- Host ULID layer ids map to synthetic PSD `LyrI` = 1..n export order (not ULID hash) so cmls stays stable across re-export of same write order.
- Pairing rule absolute: incomplete pair → skip both halves and status-note; never write 1065 alone.
- Indexed remains **destructive layer quantize** (not a full document color-mode switch + non-destructive palette editor in the model) — honest residual vs Photoshop Mode.
