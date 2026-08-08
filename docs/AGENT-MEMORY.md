# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (toolbar flyouts + clearLayerRect / fill-flood-crop)
**Tip commit:** (pin after push) · branch `main`
**Contract:** README · _SPINE · CLAUDE.md · mockup/ · task IDs from docs/09 §4  
**Human blockers:** [`docs/human-required.md`](human-required.md)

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

## This session (landed)

| Commit | Piece |
|--------|--------|
| (this) | **Toolbar flyouts** (`02` §5.1) — pen/heal/eraser/… share one slot |
| 2c46955 | **clearLayerRect** record/play (Cut / marquee clear) |
| 4074f8f | **flipLayer** + prior flip/rotate document; resize paint dual-write |
| e9630f9 | **flipDocument / rotateDocument** record/play; resizeDocument paint dual-write |
| cf4bb7b | **fillLayer / floodFill / cropDocument / newGroup** record/play + dual-write |
| fb13871 | **newLayer** record/play (fixed layerId) |
| e0bfa2b | setLayerColorLabel + setSmartPlacement; mirror re-getState per step |
| Prior | translate, flatten, lock, reorder |

## Tests

actionsSession **13** · recordability **50** · play_with_paint **17** · uiScriptBridge **14**

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · residual P6-01/02 stronger |

## Blocked

See **`docs/human-required.md`**.

## Decisions

- Toolbar: `TOOLBAR_SLOTS` in `tools/toolbarSlots.ts` is canonical; flyout open = long-press 400ms / RMB / drag 4px; Alt-click cycles; Shift+letter cycles (keyboard).
- After corePlayAction: applyActionStepsToSessionMirror + present (**re-read store each step**).
- newLayer {layerId, name, previewColor?} — fixed id for re-play + paint ensure.
- newGroup {groupId, name} — fixed id; DocTree host-driven; structural Ok on play.
- fillLayer / floodFill: coreFillLayer / coreFloodFill auto-record; paint play dual-write.
- cropDocument: coreCropWorkspace records; DocTree resize_document_canvas + paint crop_to_rect; session width/height + clear selection.
- flipDocument {horizontal, vertical}; rotateDocument {quarters} (odd → swap w/h); resizeDocument paint `ws.resize`.
- flipLayer {layerId, horizontal, vertical} — single-layer paint flip; Edit ▸ Transform records.
- clearLayerRect {layerId,x,y,w,h} — transparent rect; params-only (no pixel payload in action JSON).
- setLayerColorLabel 0–7 host chrome; setSmartPlacement paint SO + session.
