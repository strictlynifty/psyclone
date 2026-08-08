# Agent memory — durable handoff (read first every session)

**Last updated:** 2026-08-08 (open/close Document Actions record)
**Tip:** `5150dd7` · branch `main` (HEAD pin `131a143`)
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

## This session (landed on main)

| Commit | Piece |
|--------|--------|
| `f77ef1b` | Layer Comps/artboards/export Actions record; applyLayerComp core dual-write |
| `151e878` | Layer duplicate/delete/merge/flatten record; **play suspends recording** |
| `8562285` | convertProfile script tags WorkingSpace + menu record |
| `5150dd7` | openDocument / closeDocument record on File Open/Close |

## Tests

actionsSession **4** · uiScriptBridge **7** · full `@psyclone/ui` was green earlier this session

## Phase map (honest)

| Phase | Product-complete |
|-------|------------------|
| **3** | **NO** — human-required A–C (style goldens, 3-OS glyphs, packaged kill) |
| **5** | B.1 GAP · iPad human |
| **6** | CAF OUT · ADR-025 codecs · residual polish continues |

## Blocked (agent cannot finish alone)

See **`docs/human-required.md`** gates A–H.

## Decisions

- Action JSON export uses the same step shape as Run Script for round-trip.
- Recording only while Record is on; **`playNamedAction` forces recording off for the play duration and restores the prior flag**.
- Panel Apply Comp records **before** async core dual-write so a failed flatten still leaves a step.
- Export WebP/GIF/BMP/TGA/ICO/HDR remain UI-only (not on P6-01 script seed) — only png/jpeg/tiff map to recordable ids.
- Script `convertProfile` is **assign/tag** on the host path; full pixel matrix convert is Edit ▸ Convert to Profile.
